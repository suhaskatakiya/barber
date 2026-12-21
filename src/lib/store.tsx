"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { DEFAULT_REGION, type RegionCode } from "@/config/regions";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import { PREFERENCES_COPY } from "@/content/copy";
import { detectRegionFromLocales, getBrowserLocales } from "@/lib/region";
import type {
  AppState,
  BeardPreferences,
  CapturedPhoto,
  ConsentState,
  PhotoAngle,
  PreviewOption,
} from "@/lib/types";

type Action =
  | { type: "SET_REGION_AUTO"; region: RegionCode }
  | { type: "SET_REGION_MANUAL"; region: RegionCode }
  | { type: "SET_CONSENT"; patch: Partial<ConsentState> }
  | { type: "SET_PHOTO"; angle: PhotoAngle; photo: CapturedPhoto }
  | { type: "DELETE_PHOTOS" }
  | { type: "SET_PREFERENCES"; patch: Partial<BeardPreferences> }
  | { type: "SET_PREVIEWS_LOADING" }
  | { type: "SET_PREVIEWS_SUCCESS"; options: PreviewOption[] }
  | { type: "SET_PREVIEWS_ERROR"; message: string }
  | { type: "SELECT_PREVIEW"; id: string }
  | { type: "RESET_ALL" };

function createInitialState(): AppState {
  return {
    region: DEFAULT_REGION,
    regionIsManual: false,
    consent: {
      isAdult18Plus: false,
      briefOnlyConsent: false,
      marketingPhotoConsent: false,
    },
    photos: {
      front: null,
      side: null,
    },
    photosDeletedNotice: false,
    preferences: { ...DEFAULT_PREFERENCES },
    previewStatus: "idle",
    previewError: null,
    previewOptions: [],
    selectedPreviewId: null,
  };
}

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "SET_REGION_AUTO":
      if (state.regionIsManual) return state;
      return { ...state, region: action.region };

    case "SET_REGION_MANUAL":
      return { ...state, region: action.region, regionIsManual: true };

    case "SET_CONSENT":
      return {
        ...state,
        consent: { ...state.consent, ...action.patch },
      };

    case "SET_PHOTO":
      return {
        ...state,
        photos: {
          ...state.photos,
          [action.angle]: action.photo,
        },
        photosDeletedNotice: false,
        // Reset previously generated previews when photos change.
        previewStatus: "idle",
        previewError: null,
        previewOptions: [],
        selectedPreviewId: null,
      };

    case "DELETE_PHOTOS":
      return {
        ...state,
        photos: { front: null, side: null },
        photosDeletedNotice: true,
        previewStatus: "idle",
        previewError: null,
        previewOptions: [],
        selectedPreviewId: null,
      };

    case "SET_PREFERENCES": {
      const nextNotes =
        action.patch.notes !== undefined
          ? action.patch.notes.slice(0, PREFERENCES_COPY.maxNotesChars)
          : state.preferences.notes;

      return {
        ...state,
        preferences: {
          ...state.preferences,
          ...action.patch,
          notes: nextNotes,
        },
        // Invalidate previews whenever preferences change so brief stays accurate.
        previewStatus: "idle",
        previewError: null,
        previewOptions: [],
        selectedPreviewId: null,
      };
    }

    case "SET_PREVIEWS_LOADING":
      return {
        ...state,
        previewStatus: "loading",
        previewError: null,
      };

    case "SET_PREVIEWS_SUCCESS":
      return {
        ...state,
        previewStatus: "success",
        previewError: null,
        previewOptions: action.options,
        selectedPreviewId:
          state.selectedPreviewId &&
          action.options.some((opt) => opt.id === state.selectedPreviewId)
            ? state.selectedPreviewId
            : (action.options[0]?.id ?? null),
      };

    case "SET_PREVIEWS_ERROR":
      return {
        ...state,
        previewStatus: "error",
        previewError: action.message,
      };

    case "SELECT_PREVIEW":
      return { ...state, selectedPreviewId: action.id };

    case "RESET_ALL": {
      const fresh = createInitialState();
      return {
        ...fresh,
        region: state.region,
        regionIsManual: state.regionIsManual,
      };
    }

    default:
      return state;
  }
}

interface StoreContextValue {
  state: AppState;
  setRegion: (region: RegionCode) => void;
  setConsent: (patch: Partial<ConsentState>) => void;
  setPhoto: (angle: PhotoAngle, photo: CapturedPhoto) => void;
  deletePhotos: () => void;
  setPreferences: (patch: Partial<BeardPreferences>) => void;
  setPreviewsLoading: () => void;
  setPreviewsSuccess: (options: PreviewOption[]) => void;
  setPreviewsError: (message: string) => void;
  selectPreview: (id: string) => void;
  resetAll: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

/**
 * Single typed in-memory store for BeardBrief.
 * Deliberately uses React state only (no localStorage, sessionStorage, IndexedDB, or cookies)
 * so deleting photos or refreshing leaves zero photo data behind.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);

  useEffect(() => {
    const detected = detectRegionFromLocales(getBrowserLocales());
    dispatch({ type: "SET_REGION_AUTO", region: detected });
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      setRegion: (region) => dispatch({ type: "SET_REGION_MANUAL", region }),
      setConsent: (patch) => dispatch({ type: "SET_CONSENT", patch }),
      setPhoto: (angle, photo) => dispatch({ type: "SET_PHOTO", angle, photo }),
      deletePhotos: () => dispatch({ type: "DELETE_PHOTOS" }),
      setPreferences: (patch) => dispatch({ type: "SET_PREFERENCES", patch }),
      setPreviewsLoading: () => dispatch({ type: "SET_PREVIEWS_LOADING" }),
      setPreviewsSuccess: (options) =>
        dispatch({ type: "SET_PREVIEWS_SUCCESS", options }),
      setPreviewsError: (message) => dispatch({ type: "SET_PREVIEWS_ERROR", message }),
      selectPreview: (id) => dispatch({ type: "SELECT_PREVIEW", id }),
      resetAll: () => dispatch({ type: "RESET_ALL" }),
    }),
    [state]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useAppStore must be used inside StoreProvider.");
  }
  return ctx;
}
