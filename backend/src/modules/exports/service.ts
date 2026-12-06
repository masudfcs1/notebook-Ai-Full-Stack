import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import PDFDocument from 'pdfkit';
import JSZip from 'jszip';
import { ExportFormat, Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { env } from '@/config';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, notifyUser, parseIdOrUuid } from '@/shared/notebook-access';

interface StrokePoint {
  x: number;
  y: number;
}

interface StrokeObject {
  points?: StrokePoint[];
  color?: string;
  width?: number;
  opacity?: number;
}

interface StickyNoteObject {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  color?: string;
  content?: string;
}

const PAGE_DIMS: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  LETTER: [612, 792],
  A5: [419.53, 595.28],
  WIDESCREEN: [842, 474],
};

export class ExportsService {
  private getExportsDir(): string {
    const dir = path.resolve(env.UPLOAD_PATH, 'exports');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  async list(userId: number) {
    return prisma.exportJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        notebook: { select: { id: true, title: true } },
      },
    });
  }

  async getById(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const job = await prisma.exportJob.findFirst({
      where: { ...where, userId },
      include: { notebook: { select: { id: true, title: true } } },
    });
    if (!job) throw AppError.notFound('Export job not found');
    return job;
  }

  async createExport(
    userId: number,
    notebookIdOrUuid: string,
    options: {
      format: ExportFormat;
      pageSize: string;
      orientation: string;
      quality: string;
      pageIds?: number[];
      includeAnnotations: boolean;
      includeBackgrounds: boolean;
      includeImages: boolean;
      renderedImages?: Array<{ pageId: number; dataUrl: string }>;
    }
  ) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'VIEWER');

    const pages = await prisma.page.findMany({
      where: {
        notebookId: notebook.id,
        ...(options.pageIds && options.pageIds.length > 0 ? { id: { in: options.pageIds } } : {}),
      },
      orderBy: { sortOrder: 'asc' },
    });

    if (pages.length === 0) {
      throw AppError.badRequest('No pages matched for export');
    }

    const job = await prisma.exportJob.create({
      data: {
        userId,
        notebookId: notebook.id,
        format: options.format,
        options: {
          pageSize: options.pageSize,
          orientation: options.orientation,
          quality: options.quality,
          pageCount: pages.length,
        } as Prisma.InputJsonValue,
        status: 'PROCESSING',
      },
    });

    try {
      const exportsDir = this.getExportsDir();
      const safeTitle =
        notebook.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 40) || 'notebook';
      const baseName = `${safeTitle}-${job.uuid.slice(0, 8)}`;

      let fileName = `${baseName}.pdf`;
      let storagePath = path.join(exportsDir, fileName);

      if (options.format === 'PDF') {
        await this.renderPdf(storagePath, notebook.title, pages, options);
      } else if (options.format === 'ZIP') {
        fileName = `${baseName}.zip`;
        storagePath = path.join(exportsDir, fileName);
        await this.renderZip(storagePath, notebook, pages, options);
      } else {
        // PNG or JPEG
        const ext = options.format === 'JPEG' ? 'jpg' : 'png';
        const firstImage = options.renderedImages?.[0];
        if (firstImage && pages.length === 1) {
          const match = /^data:image\/[^;]+;base64,(.+)$/.exec(firstImage.dataUrl);
          if (match) {
            fileName = `${baseName}.${ext}`;
            storagePath = path.join(exportsDir, fileName);
            await fsp.writeFile(storagePath, Buffer.from(match[1], 'base64'));
          } else {
            fileName = `${baseName}.zip`;
            storagePath = path.join(exportsDir, fileName);
            await this.renderZip(storagePath, notebook, pages, options);
          }
        } else {
          // Multi-page image export -> package rendered images + markdown/JSON in ZIP
          fileName = `${baseName}-${ext}.zip`;
          storagePath = path.join(exportsDir, fileName);
          await this.renderZip(storagePath, notebook, pages, options);
        }
      }

      const fileUrl = `/uploads/exports/${fileName}`;
      const completed = await prisma.exportJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          fileUrl,
          storagePath,
          completedAt: new Date(),
        },
        include: { notebook: { select: { id: true, title: true } } },
      });

      await notifyUser({
        userId,
        type: 'export.completed',
        title: `Export ready: ${notebook.title}`,
        message: `Your ${options.format} export (${pages.length} page${pages.length > 1 ? 's' : ''}) is ready to download.`,
        link: fileUrl,
        metadata: { exportId: job.id, fileUrl },
      });

      return completed;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Export failed';
      await prisma.exportJob.update({
        where: { id: job.id },
        data: { status: 'FAILED', errorMessage: message },
      });
      throw AppError.internal(message);
    }
  }

  private async renderPdf(
    outputPath: string,
    notebookTitle: string,
    pages: Array<{
      id: number;
      title: string;
      pageNumber: number;
      paperBackground: string;
      templateId: string;
      plainText: string;
      drawingData: Prisma.JsonValue;
      stickyNotes: Prisma.JsonValue;
    }>,
    options: {
      pageSize: string;
      orientation: string;
      includeAnnotations: boolean;
      includeBackgrounds: boolean;
      renderedImages?: Array<{ pageId: number; dataUrl: string }>;
    }
  ): Promise<void> {
    const baseDims = PAGE_DIMS[options.pageSize] ?? PAGE_DIMS.A4;
    const width = options.orientation === 'LANDSCAPE' ? baseDims[1] : baseDims[0];
    const height = options.orientation === 'LANDSCAPE' ? baseDims[0] : baseDims[1];

    await new Promise<void>((resolve, reject) => {
      const doc = new PDFDocument({ size: [width, height], margin: 48, autoFirstPage: false });
      const stream = fs.createWriteStream(outputPath);
      stream.on('finish', resolve);
      stream.on('error', reject);
      doc.pipe(stream);

      for (const page of pages) {
        doc.addPage({ size: [width, height], margin: 48 });

        // Paper background
        if (options.includeBackgrounds) {
          doc.save();
          doc.rect(0, 0, width, height).fill(page.paperBackground || '#FAF8F4');
          if (page.templateId.includes('ruled') || page.templateId === 'cornell-notes') {
            doc.strokeColor('#E2E8F0').lineWidth(0.6);
            for (let y = 96; y < height - 48; y += 24) {
              doc
                .moveTo(48, y)
                .lineTo(width - 48, y)
                .stroke();
            }
          } else if (page.templateId.includes('grid')) {
            doc.strokeColor('#E2E8F0').lineWidth(0.5);
            for (let x = 48; x < width - 48; x += 20) {
              doc
                .moveTo(x, 72)
                .lineTo(x, height - 48)
                .stroke();
            }
            for (let y = 72; y < height - 48; y += 20) {
              doc
                .moveTo(48, y)
                .lineTo(width - 48, y)
                .stroke();
            }
          }
          doc.restore();
        }

        const snapshot = options.renderedImages?.find((img) => img.pageId === page.id);
        if (snapshot) {
          const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/.exec(snapshot.dataUrl);
          if (match) {
            doc.image(Buffer.from(match[2], 'base64'), 0, 0, { width, height });
            continue;
          }
        }

        // Header
        doc
          .fillColor('#64748B')
          .fontSize(9)
          .text(`${notebookTitle}  •  Page ${page.pageNumber}`, 48, 28);
        doc.fillColor('#0F172A').fontSize(18).text(page.title, 48, 52);

        // Rich Text (plainText representation)
        if (page.plainText?.trim()) {
          doc
            .fillColor('#1E293B')
            .fontSize(11)
            .text(page.plainText, 48, 88, {
              width: width - 96,
              lineGap: 4,
            });
        }

        // Drawing strokes
        if (
          options.includeAnnotations &&
          page.drawingData &&
          typeof page.drawingData === 'object'
        ) {
          const drawing = page.drawingData as { strokes?: StrokeObject[] };
          const scaleX = width / 900;
          const scaleY = height / 1200;
          for (const stroke of drawing.strokes ?? []) {
            const pts = stroke.points ?? [];
            if (pts.length < 2) continue;
            doc.save();
            doc
              .strokeColor(stroke.color || '#1E293B')
              .lineWidth(Math.max((stroke.width ?? 2) * scaleX, 0.8))
              .strokeOpacity(stroke.opacity ?? 1);
            doc.moveTo(pts[0].x * scaleX, pts[0].y * scaleY);
            for (let i = 1; i < pts.length; i += 1) {
              doc.lineTo(pts[i].x * scaleX, pts[i].y * scaleY);
            }
            doc.stroke();
            doc.restore();
          }
        }

        // Sticky Notes
        if (options.includeAnnotations && Array.isArray(page.stickyNotes)) {
          const scaleX = width / 900;
          const scaleY = height / 1200;
          for (const sticky of page.stickyNotes as StickyNoteObject[]) {
            const sx = (sticky.x ?? 60) * scaleX;
            const sy = (sticky.y ?? 120) * scaleY;
            const sw = (sticky.width ?? 180) * scaleX;
            const sh = (sticky.height ?? 140) * scaleY;
            doc.save();
            doc.roundedRect(sx, sy, sw, sh, 6).fillAndStroke(sticky.color || '#FEF08A', '#EAB308');
            if (sticky.content) {
              doc
                .fillColor('#1E293B')
                .fontSize(9)
                .text(sticky.content, sx + 8, sy + 8, {
                  width: Math.max(sw - 16, 40),
                  height: Math.max(sh - 16, 20),
                });
            }
            doc.restore();
          }
        }
      }

      doc.end();
    });
  }

  private async renderZip(
    outputPath: string,
    notebook: { id: number; title: string; description: string | null },
    pages: Array<{
      id: number;
      title: string;
      pageNumber: number;
      plainText: string;
      richTextContent: Prisma.JsonValue;
      drawingData: Prisma.JsonValue;
      stickyNotes: Prisma.JsonValue;
    }>,
    options: { renderedImages?: Array<{ pageId: number; dataUrl: string }> }
  ): Promise<void> {
    const zip = new JSZip();
    zip.file('notebook-backup.json', JSON.stringify({ notebook, pages }, null, 2));

    for (const page of pages) {
      const md = `# ${page.title}\n\n${page.plainText}\n`;
      zip.file(`pages/page-${page.pageNumber}.md`, md);

      const snapshot = options.renderedImages?.find((img) => img.pageId === page.id);
      if (snapshot) {
        const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/.exec(snapshot.dataUrl);
        if (match) {
          zip.file(
            `images/page-${page.pageNumber}.${match[1] === 'jpeg' ? 'jpg' : 'png'}`,
            Buffer.from(match[2], 'base64')
          );
        }
      }
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    await fsp.writeFile(outputPath, zipBuffer);
  }
}

export const exportsService = new ExportsService();
