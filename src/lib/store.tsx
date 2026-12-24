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
import { PREFERENCES_COPY } from "@/content/copy";
import { DEFAULT_PREFERENCES } from "@/lib/brief";
import { computePreviewInputKey, refreshOptionsFeasibility } from "@/lib/previewFlow";
import { detectRegionFromLocales, getBrowserLocales } from "@/lib/region";
import type {
  AppState,
  BeardPreferences,
  CapturedPhoto,
  ConsentState,
  PhotoAngle,
  PreviewOption,
} from "@/lib/types";

function createEphemeralSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export type AppAction =
  | { type: "SET_REGION_AUTO"; region: RegionCode }
  | { type: "SET_REGION_MANUAL"; region: RegionCode }
  | { type: "SET_CONSENT"; patch: Partial<ConsentState> }
  | { type: "SET_PHOTO"; angle: PhotoAngle; photo: CapturedPhoto }
  | { type: "DELETE_PHOTOS" }
  | { type: "SET_PREFERENCES"; patch: Partial<BeardPreferences> }
  | { type: "SET_PREVIEWS_LOADING" }
  | {
      type: "SET_PREVIEWS_SUCCESS";
      options: PreviewOption[];
      provider: "mock" | "gemini";
      inputKey: string | null;
      callsUsed?: number;
      retriesUsed?: number;
      quotaExhausted?: boolean;
    }
  | {
      type: "SET_PREVIEWS_ERROR";
      message: string;
      provider?: "mock" | "gemini";
      inputKey?: string | null;
      callsUsed?: number;
      retriesUsed?: number;
      quotaExhausted?: boolean;
    }
  | { type: "SELECT_PREVIEW"; id: string }
  | { type: "RESET_ALL" };

export function createInitialState(): AppState {
  return {
    sessionId: createEphemeralSessionId(),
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
    previewProvider: "mock",
    previewCallsUsed: 0,
    previewRetriesUsed: 0,
    previewQuotaExhausted: false,
    previewInputKey: null,
    previewsStale: false,
    previewOptions: [],
    selectedPreviewId: null,
  };
}

function reconcilePreviewFreshness(
  state: AppState,
  nextFront: CapturedPhoto | null,
  nextPreferences: BeardPreferences
): Pick<AppState, "previewStatus" | "previewError" | "previewsStale"> {
  const hasGeneratedState =
    state.previewOptions.length > 0 || state.previewStatus === "error";

  if (!hasGeneratedState || !state.previewInputKey) {
    return {
      previewStatus: state.previewStatus,
      previewError: state.previewError,
      previewsStale: false,
    };
  }

  const nextKey = computePreviewInputKey(nextFront, nextPreferences);
  const matches = Boolean(nextKey && nextKey === state.previewInputKey);

  if (matches) {
    // Inputs match the last preview attempt again — restore valid previews/status.
    return {
      previewStatus: state.previewOptions.length > 0 ? "success" : "error",
      previewError: state.previewError,
      previewsStale: false,
    };
  }

  // Front photo or visual preferences changed — mark previews stale without
  // resetting sessionId, call counters, or retry counters.
  return {
    previewStatus: "idle",
    previewError: null,
    previewsStale: true,
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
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

    case "SET_PHOTO": {
      const nextPhotos = {
        ...state.photos,
        [action.angle]: action.photo,
      };

      // The 45° side photo is kept strictly on-device as barber reference and is never
      // sent to the provider — attach it locally without invalidating valid previews.
      if (action.angle === "side") {
        return {
          ...state,
          photos: nextPhotos,
          photosDeletedNotice: false,
          previewOptions: state.previewOptions.map((option) => ({
            ...option,
            sideImageUrl: action.photo.dataUrl,
          })),
        };
      }

      // Replacing the front photo uses the same consistency/freshness check as preferences.
      const freshness = reconcilePreviewFreshness(
        state,
        nextPhotos.front,
        state.preferences
      );

      return {
        ...state,
        photos: nextPhotos,
        photosDeletedNotice: false,
        ...freshness,
      };
    }

    case "DELETE_PHOTOS":
      // Deleting photos wipes all photo & preview data but preserves sessionId and quotas.
      return {
        ...state,
        photos: { front: null, side: null },
        photosDeletedNotice: true,
        previewStatus: "idle",
        previewError: null,
        previewInputKey: null,
        previewsStale: false,
        previewOptions: [],
        selectedPreviewId: null,
      };

    case "SET_PREFERENCES": {
      const nextNotes =
        action.patch.notes !== undefined
          ? action.patch.notes.slice(0, PREFERENCES_COPY.maxNotesChars)
          : state.preferences.notes;

      const nextPreferences: BeardPreferences = {
        ...state.preferences,
        ...action.patch,
        notes: nextNotes,
      };

      const freshness = reconcilePreviewFreshness(
        state,
        state.photos.front,
        nextPreferences
      );

      // Refresh upkeep-dependent feasibility notes cleanly when existing previews stay valid.
      const nextOptions =
        state.previewOptions.length > 0 && !freshness.previewsStale
          ? refreshOptionsFeasibility(state.previewOptions, nextPreferences)
          : state.previewOptions;

      return {
        ...state,
        preferences: nextPreferences,
        previewOptions: nextOptions,
        ...freshness,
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
        previewProvider: action.provider,
        previewInputKey: action.inputKey,
        previewsStale: false,
        previewCallsUsed: action.callsUsed ?? state.previewCallsUsed,
        previewRetriesUsed: action.retriesUsed ?? state.previewRetriesUsed,
        previewQuotaExhausted: action.quotaExhausted ?? state.previewQuotaExhausted,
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
        previewProvider: action.provider ?? state.previewProvider,
        previewInputKey:
          action.inputKey !== undefined ? action.inputKey : state.previewInputKey,
        previewsStale: false,
        previewCallsUsed: action.callsUsed ?? state.previewCallsUsed,
        previewRetriesUsed: action.retriesUsed ?? state.previewRetriesUsed,
        previewQuotaExhausted: action.quotaExhausted ?? state.previewQuotaExhausted,
      };

    case "SELECT_PREVIEW":
      return { ...state, selectedPreviewId: action.id };

    case "RESET_ALL": {
      // Clear user data & previews, but preserve sessionId and quota counters so
      // clicking "Start over" can never bypass backend session limits.
      const fresh = createInitialState();
      return {
        ...fresh,
        sessionId: state.sessionId,
        region: state.region,
        regionIsManual: state.regionIsManual,
        previewProvider: state.previewProvider,
        previewCallsUsed: state.previewCallsUsed,
        previewRetriesUsed: state.previewRetriesUsed,
        previewQuotaExhausted: state.previewQuotaExhausted,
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
  setPreviewsSuccess: (payload: {
    options: PreviewOption[];
    provider: "mock" | "gemini";
    inputKey: string | null;
    callsUsed?: number;
    retriesUsed?: number;
    quotaExhausted?: boolean;
  }) => void;
  setPreviewsError: (payload: {
    message: string;
    provider?: "mock" | "gemini";
    inputKey?: string | null;
    callsUsed?: number;
    retriesUsed?: number;
    quotaExhausted?: boolean;
  }) => void;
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
      setPreviewsSuccess: (payload) =>
        dispatch({ type: "SET_PREVIEWS_SUCCESS", ...payload }),
      setPreviewsError: (payload) => dispatch({ type: "SET_PREVIEWS_ERROR", ...payload }),
      selectPreview: (id) => dispatch({ type: "SELECT_PREVIEW", id }),
      resetAll: () => {
        dispatch({ type: "RESET_ALL" });
        // Revoke server-bound consent acknowledgement without resetting preview quotas.
        if (typeof fetch === "function") {
          void fetch("/api/consent", {
            method: "DELETE",
            credentials: "same-origin",
            cache: "no-store",
          }).catch(() => {});
        }
      },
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
