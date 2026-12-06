import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { api, clearStoredTokens, setStoredTokens } from '@/services/api';
import { User, UserPreferences } from '@/types/inkfolio';

interface AuthState {
  user: User | null;
  preferences: UserPreferences | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  preferences: null,
  loading: false,
  initialized: false,
  error: null,
};

export const fetchSession = createAsyncThunk('auth/fetchSession', async (_, { rejectWithValue }) => {
  try {
    const meRes = await api.get<User>('/auth/me');
    const prefRes = await api.get<UserPreferences>('/preferences');
    return { user: meRes.data, preferences: prefRes.data };
  } catch (err) {
    return rejectWithValue(err instanceof Error ? err.message : 'Not authenticated');
  }
});

export const loginUser = createAsyncThunk(
  'auth/login',
  async (
    payload: { email: string; password: string; rememberMe?: boolean },
    { rejectWithValue }
  ) => {
    try {
      const res = await api.post<{ user: User; accessToken?: string; refreshToken?: string }>(
        '/auth/login',
        payload
      );
      setStoredTokens(res.data.accessToken, res.data.refreshToken);
      const prefRes = await api.get<UserPreferences>('/preferences');
      return { user: res.data.user, preferences: prefRes.data };
    } catch (err) {
      return rejectWithValue(err instanceof Error ? err.message : 'Login failed');
    }
  }
);

export const loginDemoUser = createAsyncThunk(
  'auth/demoLogin',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.post<{ user: User; accessToken?: string; refreshToken?: string }>(
        '/auth/demo-login',
        {}
      );
      setStoredTokens(res.data.accessToken, res.data.refreshToken);
      const prefRes = await api.get<UserPreferences>('/preferences');
      return { user: res.data.user, preferences: prefRes.data };
    } catch (err) {
      return rejectWithValue(err instanceof Error ? err.message : 'Demo login failed');
    }
  }
);

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await api.post('/auth/logout', {});
  } catch {
    // Ignore errors during logout
  } finally {
    clearStoredTokens();
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<User | null>) {
      state.user = action.payload;
    },
    setPreferences(state, action: PayloadAction<UserPreferences | null>) {
      state.preferences = action.payload;
    },
    clearAuthError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSession.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSession.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.preferences = action.payload.preferences;
        state.error = null;
      })
      .addCase(fetchSession.rejected, (state) => {
        state.loading = false;
        state.initialized = true;
        state.user = null;
        state.preferences = null;
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.preferences = action.payload.preferences;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || 'Login failed';
      })
      .addCase(loginDemoUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginDemoUser.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.preferences = action.payload.preferences;
      })
      .addCase(loginDemoUser.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || 'Demo login failed';
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.preferences = null;
        state.initialized = true;
      });
  },
});

export const { setUser, setPreferences, clearAuthError } = authSlice.actions;
export default authSlice.reducer;
