import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UiState {
  theme: 'light' | 'dark' | 'system';
  commandPaletteOpen: boolean;
  sidebarCollapsed: boolean;
  unreadNotifications: number;
}

const initialState: UiState = {
  theme: 'light',
  commandPaletteOpen: false,
  sidebarCollapsed: false,
  unreadNotifications: 0,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setTheme(state, action: PayloadAction<'light' | 'dark' | 'system'>) {
      state.theme = action.payload;
    },
    setCommandPaletteOpen(state, action: PayloadAction<boolean>) {
      state.commandPaletteOpen = action.payload;
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    setUnreadNotifications(state, action: PayloadAction<number>) {
      state.unreadNotifications = action.payload;
    },
  },
});

export const {
  setTheme,
  setCommandPaletteOpen,
  setSidebarCollapsed,
  setUnreadNotifications,
} = uiSlice.actions;
export default uiSlice.reducer;
