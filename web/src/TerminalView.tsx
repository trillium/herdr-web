import { useTerminalFocusRequest } from "./useTerminalFocusRequest";
import { useCommandDraft } from "./commandDrafts";
import {
  ChevronsDown,
  Copy,
  ExternalLink,
  Keyboard,
  Link,
  Paperclip,
  CornerDownRight,
  Plus,
  Send,
  Smartphone,
  SkipForward,
  SquareTerminal,
  TextCursorInput,
  X,
} from "lucide-react";
import TerminalViewersCard from "./TerminalViewersCard";
import { parseMobileModeStatus } from "./mobileMode";
import { useLongPress } from "./overlays";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, DragEvent, KeyboardEvent, PointerEvent as ReactPointerEvent, RefObject } from "react";
import { autosizeMobileCommandTextarea } from "./mobileCommandTextarea";
import {
  decideCommandSubmit,
  noteCommandSubmitSeen,
  subscribeCommandSubmitRequests,
} from "./commandSubmit";
import type { CommandSubmitSignal } from "./commandSubmit";
import {
  CTRL_ENTER_SEQUENCE,
  encodeMobileTerminalChord,
  formatMobileTerminalChord,
  MOBILE_TERMINAL_MODIFIERS,
  MOBILE_TERMINAL_SPECIAL_KEYS,
  mobileTerminalPrintableKey,
} from "./mobileTerminalControls";
import type { MobileTerminalChordKey } from "./mobileTerminalControls";
import { MobileTerminalKeyButton } from "./MobileTerminalKeyButton";
import { ConfirmDialog } from "./overlays";
import { randomId } from "./randomId";
import { useNextAgentSide } from "./nextAgentSide";
import { logClientEvent } from "./clientLog";
import {
  postVoiceCommandSubmit,
  VOICE_ENDER_SOURCE,
  VOICE_ENDER_SUBMIT_MODE,
} from "./voiceEnder";
import { addNativeResumeHandler } from "./native";
import { clearSavedPaneState } from "./savedPaneState";
import { shellQuote } from "./shell";
import {
  isNonRetryableTerminalClose,
  isTerminalAttachConflictClose,
  isTerminalKickClearStateClose,
  MAX_TERMINAL_ATTACH_CONFLICT_RETRIES,
  parseTerminalCloseReason,
  terminalConnectionCopy,
  terminalConnectionOverlayDelayMs,
} from "./terminalConnectionStatus";
import type { TerminalConnectionState } from "./terminalConnectionStatus";
import {
  findFirstUrlInSelection,
  normalizeMobileTerminalCopyText,
  openableHttpUrl,
} from "./terminalSelection";
import { GhosttyRenderer, isUsableTerminalSize } from "./terminalRenderer";
import { TerminalMeasurePump } from "./terminalMeasure";
import type { Theme } from "./theme";
import type { MobileTerminalTouchEvent, TerminalRenderer, TerminalSize } from "./terminalRenderer";
import { planComposerDelivery } from "./terminalPaste";
import {
  appendTerminalInputBatch,
  drainTerminalInputBatch,
  emptyTerminalInputBatch,
  shouldSendTerminalInputImmediately,
} from "./terminalInputTransport";
import type { TerminalInputTransport } from "./terminalInputTransport";
import { DEFAULT_TERMINAL_OUTPUT_COALESCE_MS } from "./terminalOutputCoalescing";
import {
  createTerminalOutputFrameDecoder,
  isTerminalOutputGzipAcknowledgement,
  terminalOutputGzipSupported,
} from "./terminalOutputEncoding";
import { DEFAULT_TERMINAL_FONT_SIZE_PX } from "./terminalPrefs";
import {
  TERMINAL_FOREGROUND_FAST_ATTEMPTS,
  TERMINAL_FOREGROUND_CONNECT_TIMEOUT_MS,
  TERMINAL_FOREGROUND_SIGNAL_COALESCE_MS,
  terminalReconnectPolicy,
} from "./terminalReconnectPolicy";
import type { TerminalReconnectMode } from "./terminalReconnectPolicy";
import {
  DEFAULT_MOBILE_COMPACT_CONTROLS,
  DEFAULT_MOBILE_TOUCH_SELECTION_ENDPOINT_TIMEOUT_MS,
} from "./mobileTerminalPrefs";
import type {
  MobileLongPressBehavior,
  MobileTerminalTapTarget,
  MobileTouchSelectionEndpointTimeoutMs,
} from "./mobileTerminalPrefs";
import {
  advanceTerminalScrollOffset,
  isTerminalScrolledAwayFromPresent,
} from "./terminalScrollPresence";
import type { PaneInfo } from "./types";
import {
  UploadConflictError,
  uploadWithOverwritePrompt,
} from "./terminalUploads";
import type { UploadCandidate, UploadedFile } from "./terminalUploads";

import { ParlayInput } from "./ParlayInput";
import { PaneLinkDeduper, ingestPaneLinks } from "./paneLinks";
import { usePhoneLayout } from "./phoneLayout";

type TerminalRendererFactory = (
  fontSizePx: number,
  cursorBlink: boolean,
  theme?: Theme,
) => TerminalRenderer;

type Props = {
  bridgeId: string;
  pane: PaneInfo | null;
  connectionKey: string;
  resumeToken: number;
  httpUrl: (path: string, query?: URLSearchParams) => string;
  wsUrl: (path: string, query?: URLSearchParams) => string;
  /** Whether to grab keyboard focus on attach. Off on mobile to avoid popping the keyboard. */
  autoFocus?: boolean;
  /** Wheel scroll speed multiplier; slower on desktop, faster on mobile. */
  scrollSensitivity?: number;
  /** Supplemental browser-native input controls for narrow touch screens. */
  mobileControls?: boolean;
  /** Whether to show the expanding command composer without enabling mobile terminal behavior. */
  desktopCommandComposer?: boolean;
  /** Whether Enter inserts a newline in the desktop command composer. */
  desktopCommandEnterNewline?: boolean;
  /** Whether the terminal cursor blinks. Off on touch devices. */
  cursorBlink?: boolean;
  /** App light/dark theme; the terminal palette is baked in when the pane is (re)created. */
  theme?: Theme;
  /** Terminal renderer font size in CSS pixels. */
  terminalFontSizePx?: number;
  /** Percentage scale applied to mobile terminal controls. */
  mobileControlsScalePercent?: number;
  /** Whether the mobile special-keys row is collapsed to save vertical space. */
  mobileCompactControls?: boolean;
  /** Called when the captain toggles the mobile compact-controls state. */
  onMobileCompactControlsChange?: (compact: boolean) => void;
  /** Where terminal taps should send focus on mobile. */
  mobileTapTarget?: MobileTerminalTapTarget;
  /** Gesture behavior for long-presses on touch terminals. */
  mobileLongPressBehavior?: MobileLongPressBehavior;
  /** How long the loupe endpoint waits for a second drag. */
  mobileTouchSelectionEndpointTimeoutMs?: MobileTouchSelectionEndpointTimeoutMs;
  /**
   * User-facing voice-submit switch; gates the parlay-input mount and the
   * eval `voiceEnabled` flag. Defaults ON (current behavior preserved).
   */
  voiceSubmitEnabled?: boolean;
  /** Whether the mobile command input wraps and grows while editing. */
  mobileCommandExpandingInput?: boolean;
  /** Whether Enter inserts a newline in the expanding mobile command input. */
  mobileCommandEnterNewline?: boolean;
  /** Refocus the mobile command field after Send. */
  mobileCommandFocusAfterSubmit?: boolean;
  /** Browser-to-bridge transport for terminal input payloads. */
  terminalInputTransport?: TerminalInputTransport;
  /** Delay for coalescing short terminal input payloads. Zero disables batching. */
  terminalInputBatchDelayMs?: number;
  /** Delay for coalescing terminal output frames. Zero disables output batching. */
  terminalOutputCoalesceMs?: number;
  /** Incrementing token from the parent that requests an immediate fit+resize. */
  refitToken?: number;
  /** Incrementing token from the parent that requests focus on the preferred terminal input. */
  focusToken?: number;
  /** Advance to the next agent pane (mobile "next agent"/"next tab" command). */
  onNextAgentPane?: () => void;
  /** True when the active pane is pinned; tints the mobile control row. */
  pinned?: boolean;
  /** Cycles the pane-cycle button through whichever pool paneCycleMode selects. */
  onPaneCycle?: (direction: "next" | "prev") => void;
  /** Long-press on the pane-cycle button toggles between pinned-only and all panes. */
  onPaneCycleModeToggle?: () => void;
  paneCycleMode?: "pin" | "all";
  /** Return to the previous agent pane (mobile "previous agent" command). */
  onPrevAgentPane?: () => void;
  /** Whether to maintain a hidden plain-text mirror of the visible terminal viewport. */
  terminalScreenReaderText?: boolean;
  /** Talk Back: receives screen-reader-safe plain text after terminal writes (project-jzd). */
  onAccessibleTextChange?: (text: string) => void;
  /** Whether upload filename conflicts are resolved with a numeric suffix. */
  autoRenameUploadConflicts?: boolean;
  /** Pane-specific accessible name for the terminal and its screen mirror. */
  accessibilityLabel?: string;
  /** Whether this is the currently selected terminal in a split. */
  selected?: boolean;
  /** Creates a terminal renderer for each mounted terminal pane. */
  createTerminalRenderer?: TerminalRendererFactory;
};

type UploadConflictState = {
  name: string;
  path: string;
  resolve: (replace: boolean) => void;
};
type MobileSelectionAction = {
  text: string;
  url: string;
};
type ReconnectReason =
  | "initial"
  | "close"
  | "error"
  | "stalled"
  | "resume"
  | "visible"
  | "online"
  | "resize"
  | "manual";
type TerminalRendererReady = {
  terminalId: string;
  generation: number;
  renderer: TerminalRenderer;
  measure: (mode?: "fit" | "refresh") => TerminalSize | null;
};
const MAX_UPLOAD_FILES = 8;
const DEBUG_TERMINAL_RECONNECT = false;
// Mount, the ResizeObserver's initial callback, and document.fonts.ready all
// fire within a few ms of each other on a fresh pane and each would otherwise
// send its own "resize" over the socket — one full reflow/redraw round trip
// per send. Harmless on a local bridge; visibly slow and chunky over a
// remote-proxied (double-hop) connection. Coalescing to the last one in this
// window cuts that to at most one corrective resize after the first connect.
const TERMINAL_RESIZE_SETTLE_MS = 120;

function createGhosttyTerminalRenderer(fontSizePx: number, cursorBlink: boolean) {
  return new GhosttyRenderer(fontSizePx, cursorBlink);
}

export function TerminalView({
  bridgeId,
  pane,
  connectionKey,
  resumeToken,
  httpUrl,
  wsUrl,
  autoFocus = true,
  scrollSensitivity = 1,
  mobileControls = false,
  desktopCommandComposer = false,
  desktopCommandEnterNewline = true,
  cursorBlink = true,
  theme = "dark",
  terminalFontSizePx = DEFAULT_TERMINAL_FONT_SIZE_PX,
  mobileControlsScalePercent = 100,
  mobileCompactControls = DEFAULT_MOBILE_COMPACT_CONTROLS,
  onMobileCompactControlsChange = () => {},
  mobileTapTarget = "command-input",
  mobileLongPressBehavior = "off",
  mobileTouchSelectionEndpointTimeoutMs = DEFAULT_MOBILE_TOUCH_SELECTION_ENDPOINT_TIMEOUT_MS,
  voiceSubmitEnabled = true,
  mobileCommandExpandingInput = false,
  mobileCommandEnterNewline = false,
  mobileCommandFocusAfterSubmit = false,
  terminalInputTransport = "json",
  terminalInputBatchDelayMs = 0,
  terminalOutputCoalesceMs = DEFAULT_TERMINAL_OUTPUT_COALESCE_MS,
  refitToken = 0,
  focusToken = 0,
  onNextAgentPane = () => {},
  pinned = false,
  onPaneCycle = () => {},
  onPaneCycleModeToggle = () => {},
  paneCycleMode = "pin",
  onPrevAgentPane = () => {},
  terminalScreenReaderText = false,
  onAccessibleTextChange,
  autoRenameUploadConflicts = true,
  accessibilityLabel = "Terminal",
  selected = false,
  createTerminalRenderer = createGhosttyTerminalRenderer,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCommandInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const rendererRef = useRef<TerminalRenderer | null>(null);
  const rendererGenerationRef = useRef(0);
  const rendererReadyRef = useRef<TerminalRendererReady | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const requestReconnectRef = useRef<(reason: ReconnectReason) => void>(() => {});
  const terminalInputBlockedRef = useRef(false);
  const uploadInputId = useId();
  const sendResizeRef = useRef<(size: TerminalSize) => void>(() => {});
  const inputQueueRef = useRef<string[]>([]);
  const inputFlushTimerRef = useRef<number | null>(null);
  const batchedInputRef = useRef(emptyTerminalInputBatch());
  const batchedInputFlushTimerRef = useRef<number | null>(null);
  const terminalInputEncoderRef = useRef(new TextEncoder());
  const uploadStatusTimerRef = useRef<number | null>(null);
  const uploadInFlightRef = useRef(false);
  const uploadConflictRef = useRef<UploadConflictState | null>(null);
  const connectionKeyRef = useRef(connectionKey);
  const terminalIdRef = useRef(pane?.terminal_id ?? null);
  const overlayTerminalIdRef = useRef(pane?.terminal_id ?? null);
  const delayConnectingOverlayRef = useRef(false);
  // Net lines the user has scrolled up by, tracked per TerminalView instance so each
  // split-grid pane shows its own jump-to-present control independently.
  const terminalScrollOffsetRef = useRef(0);
  const [connectionState, setConnectionState] = useState<TerminalConnectionState>("idle");
  const [closeReason, setCloseReason] = useState<string | null>(null);
  const [rendererReady, setRendererReady] = useState<TerminalRendererReady | null>(null);
  const [accessibleScreen, setAccessibleScreen] = useState("");
  const [hasAttachedForTerminal, setHasAttachedForTerminal] = useState(false);
  const terminalAttachCountRef = useRef(0);
  const [showConnectionOverlay, setShowConnectionOverlay] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadConflict, setUploadConflict] = useState<UploadConflictState | null>(null);
  const [mobileSelectionAction, setMobileSelectionAction] =
    useState<MobileSelectionAction | null>(null);
  const [mobileModeActive, setMobileModeActive] = useState(false);
  const [mobileModeSupported, setMobileModeSupported] = useState(true);
  const [scrolledAwayFromPresent, setScrolledAwayFromPresent] = useState(false);
  // Read at attach time without re-running the effect (which would re-attach the socket).
  const autoFocusRef = useRef(autoFocus);
  autoFocusRef.current = autoFocus;
  const scrollSensitivityRef = useRef(scrollSensitivity);
  scrollSensitivityRef.current = scrollSensitivity;
  const desktopCommandComposerRef = useRef(desktopCommandComposer);
  desktopCommandComposerRef.current = desktopCommandComposer;
  const mobileControlsRef = useRef(mobileControls);
  mobileControlsRef.current = mobileControls;
  const cursorBlinkRef = useRef(cursorBlink);
  cursorBlinkRef.current = cursorBlink;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const terminalFontSizePxRef = useRef(terminalFontSizePx);
  terminalFontSizePxRef.current = terminalFontSizePx;
  const mobileTapTargetRef = useRef(mobileTapTarget);
  mobileTapTargetRef.current = mobileTapTarget;
  const mobileLongPressBehaviorRef = useRef(mobileLongPressBehavior);
  mobileLongPressBehaviorRef.current = mobileLongPressBehavior;
  const mobileTouchSelectionEndpointTimeoutMsRef = useRef(
    mobileTouchSelectionEndpointTimeoutMs,
  );
  mobileTouchSelectionEndpointTimeoutMsRef.current = mobileTouchSelectionEndpointTimeoutMs;
  const terminalInputTransportRef = useRef(terminalInputTransport);
  terminalInputTransportRef.current = terminalInputTransport;
  const terminalInputBatchDelayMsRef = useRef(terminalInputBatchDelayMs);
  terminalInputBatchDelayMsRef.current = terminalInputBatchDelayMs;
  connectionKeyRef.current = connectionKey;
  terminalIdRef.current = pane?.terminal_id ?? null;

  const focusCommandInput = useCallback(() => {
    if (!mobileControlsRef.current && !desktopCommandComposerRef.current) {
      return false;
    }
    const input = mobileCommandInputRef.current;
    if (!input || input.disabled) {
      return true;
    }
    input.focus();
    return true;
  }, []);

  const setCommandControlsHeight = useCallback((heightPx: number | null) => {
    // The controls component kept the fork's `terminal-mobile-controls` class, so
    // publish the measured height under both variable names: upstream styles use
    // `--terminal-command-controls-height`, fork styles use `--terminal-mobile-controls-height`.
    if (heightPx === null) {
      stageRef.current?.style.removeProperty("--terminal-command-controls-height");
      stageRef.current?.style.removeProperty("--terminal-mobile-controls-height");
      return;
    }
    stageRef.current?.style.setProperty(
      "--terminal-command-controls-height",
      `${Math.ceil(heightPx)}px`,
    );
    stageRef.current?.style.setProperty(
      "--terminal-mobile-controls-height",
      `${Math.ceil(heightPx)}px`,
    );
  }, []);

  const focusTerminalKeyboardInput = useCallback(() => {
    rendererRef.current?.focusTextInput();
    return "terminal" as const;
  }, []);

  const focusPreferredInput = useCallback(() => {
    if (mobileControlsRef.current && mobileTapTargetRef.current === "terminal") {
      rendererRef.current?.focusTextInput();
      return;
    }
    if (!focusCommandInput()) {
      rendererRef.current?.focusTextInput();
    }
  }, [focusCommandInput]);

  const showUploadStatus = useCallback((message: string | null, timeoutMs?: number) => {
    if (uploadStatusTimerRef.current !== null) {
      window.clearTimeout(uploadStatusTimerRef.current);
      uploadStatusTimerRef.current = null;
    }
    setUploadStatus(message);
    if (message && timeoutMs) {
      uploadStatusTimerRef.current = window.setTimeout(() => {
        uploadStatusTimerRef.current = null;
        setUploadStatus(null);
      }, timeoutMs);
    }
  }, []);

  const copyText = useCallback(
    async (text: string, successMessage: string) => {
      try {
        await copyToClipboard(text);
        showUploadStatus(successMessage, 2200);
      } catch (error) {
        console.warn("selection copy failed", error);
        showUploadStatus("Copy failed", 3000);
      }
    },
    [showUploadStatus],
  );

  const handleMobileTerminalTouch = useCallback(
    (event: MobileTerminalTouchEvent) => {
      if (event.type === "url") {
        const url = openableHttpUrl(event.url);
        if (url) {
          window.open(url, "_blank", "noopener,noreferrer");
        }
        return;
      }
      const copiedText = normalizeMobileTerminalCopyText(event.text).trim();
      setMobileSelectionAction(null);
      if (!copiedText) {
        rendererRef.current?.clearSelection();
        return;
      }
      const url = findFirstUrlInSelection(copiedText);
      if (url) {
        setMobileSelectionAction({ text: copiedText, url });
        return;
      }
      rendererRef.current?.clearSelection();
      void copyText(copiedText, "Copied selection");
    },
    [copyText],
  );

  const resizePumpRef = useRef<TerminalMeasurePump | null>(null);
  if (resizePumpRef.current === null) {
    resizePumpRef.current = new TerminalMeasurePump();
  }

  const measureTerminal = useCallback(
    (renderer: TerminalRenderer, mode: "fit" | "refresh" = "fit") => {
      let size: TerminalSize | null;
      try {
        size = mode === "refresh" ? renderer.refreshMetrics() : renderer.fit();
      } catch (error) {
        if (rendererRef.current === renderer) {
          console.warn("terminal resize skipped", error);
        }
        return null;
      }
      // The container has no layout yet, so this is not a small terminal, it is
      // no measurement. Sending it would shrink the shared pty for every other
      // viewer of this terminal.
      return isUsableTerminalSize(size) ? size : null;
    },
    [],
  );

  const resizeTerminal = useCallback(
    (mode: "fit" | "refresh" = "fit") => {
      const renderer = rendererRef.current;
      if (!renderer) {
        return;
      }
      // A degenerate measurement is dropped and re-measured on the next frame
      // rather than sent; see TerminalMeasurePump.
      resizePumpRef.current?.run(
        () => (rendererRef.current === renderer ? measureTerminal(renderer, mode) : null),
        (size) => sendResizeRef.current(size),
      );
    },
    [measureTerminal],
  );

  useEffect(() => {
    const pump = resizePumpRef.current;
    return () => pump?.cancel();
  }, []);

  const sendTerminalInputFrame = useCallback(
    (socket: WebSocket, data: string) => {
      if (terminalInputTransportRef.current === "binary") {
        const encoded = terminalInputEncoderRef.current.encode(data);
        socket.send(encoded);
        return;
      }
      const payload = JSON.stringify({ type: "input", data });
      socket.send(payload);
    },
    [],
  );

  const clearBatchedInputTimer = useCallback(() => {
    if (batchedInputFlushTimerRef.current !== null) {
      window.clearTimeout(batchedInputFlushTimerRef.current);
      batchedInputFlushTimerRef.current = null;
    }
  }, []);

  const clearQueuedTerminalInput = useCallback(() => {
    inputQueueRef.current = [];
    if (inputFlushTimerRef.current !== null) {
      window.clearTimeout(inputFlushTimerRef.current);
      inputFlushTimerRef.current = null;
    }
  }, []);

  const flushQueuedTerminalInput = useCallback(() => {
    if (inputFlushTimerRef.current !== null) {
      window.clearTimeout(inputFlushTimerRef.current);
      inputFlushTimerRef.current = null;
    }
    const flush = () => {
      inputFlushTimerRef.current = null;
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) {
        // The rest of a split message cannot be delivered in order after a reconnect, and
        // left queued it would be written by a later keypress; say so instead.
        if (inputQueueRef.current.length > 0) {
          inputQueueRef.current = [];
          showUploadStatus("Connection lost while sending; part of the message may not have arrived.", 8000);
        }
        return;
      }
      const next = inputQueueRef.current.shift();
      if (next !== undefined) {
        sendTerminalInputFrame(socket, next);
      }
      if (inputQueueRef.current.length > 0) {
        inputFlushTimerRef.current = window.setTimeout(flush, 35);
      }
    };
    flush();
  }, [sendTerminalInputFrame, showUploadStatus]);

  const flushBatchedTerminalInput = useCallback(() => {
    clearBatchedInputTimer();
    const pending = batchedInputRef.current;
    if (pending.parts.length === 0) {
      batchedInputRef.current = emptyTerminalInputBatch();
      return;
    }
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN) {
      return;
    }
    const drained = drainTerminalInputBatch(pending);
    batchedInputRef.current = drained.batch;
    if (drained.data !== null) {
      sendTerminalInputFrame(socket, drained.data);
    }
  }, [clearBatchedInputTimer, sendTerminalInputFrame]);

  const scheduleBatchedTerminalInputFlush = useCallback(() => {
    clearBatchedInputTimer();
    const delayMs = terminalInputBatchDelayMsRef.current;
    batchedInputFlushTimerRef.current = window.setTimeout(flushBatchedTerminalInput, delayMs);
  }, [clearBatchedInputTimer, flushBatchedTerminalInput]);

  const sendTerminalInputData = useCallback(
    (data: string) => {
      const socket = socketRef.current;
      if (socket?.readyState !== WebSocket.OPEN) {
        return;
      }
      const delayMs = terminalInputBatchDelayMsRef.current;
      const bytes = terminalInputEncoderRef.current.encode(data).byteLength;
      if (shouldSendTerminalInputImmediately(bytes, delayMs)) {
        flushBatchedTerminalInput();
        sendTerminalInputFrame(socket, data);
        return;
      }
      const result = appendTerminalInputBatch(batchedInputRef.current, data, bytes);
      batchedInputRef.current = result.batch;
      if (result.shouldFlush) {
        flushBatchedTerminalInput();
        return;
      }
      if (batchedInputFlushTimerRef.current === null) {
        scheduleBatchedTerminalInputFlush();
      }
    },
    [flushBatchedTerminalInput, scheduleBatchedTerminalInputFlush, sendTerminalInputFrame],
  );

  const jumpToTerminalPresent = useCallback(() => {
    // All output is written to the local terminal buffer regardless of scroll position
    // (see the socket message handler), so returning to present is a local viewport reset
    // — no server round trip needed, and nothing to undershoot if output kept streaming
    // in while scrolled away.
    terminalScrollOffsetRef.current = 0;
    setScrolledAwayFromPresent(false);
    rendererRef.current?.scrollToBottom();
    focusPreferredInput();
  }, [focusPreferredInput]);

  useEffect(() => {
    if (terminalInputBatchDelayMs <= 0) {
      flushBatchedTerminalInput();
    }
  }, [flushBatchedTerminalInput, terminalInputBatchDelayMs]);

  // Re-apply scroll tuning live when crossing the desktop/mobile breakpoint,
  // without tearing down the socket.
  useEffect(() => {
    rendererRef.current?.setScrollSensitivity(scrollSensitivity);
  }, [scrollSensitivity]);

  useTerminalFocusRequest(
    focusToken,
    focusPreferredInput,
    mobileControls || !desktopCommandComposer,
  );

  useEffect(() => {
    const host = hostRef.current;
    const terminalId = pane?.terminal_id ?? null;
    const previousOverlayTerminalId = overlayTerminalIdRef.current;
    delayConnectingOverlayRef.current = Boolean(
      terminalId && previousOverlayTerminalId && previousOverlayTerminalId !== terminalId,
    );
    overlayTerminalIdRef.current = terminalId;
    rendererReadyRef.current = null;
    setRendererReady(null);
    setAccessibleScreen("");
    setHasAttachedForTerminal(false);
    terminalAttachCountRef.current = 0;
    setShowConnectionOverlay(false);
    setCloseReason(null);
    terminalInputBlockedRef.current = false;
    terminalScrollOffsetRef.current = 0;
    setScrolledAwayFromPresent(false);
    if (!host || !terminalId) {
      setConnectionState("idle");
      host?.replaceChildren();
      return;
    }

    host.replaceChildren();
    let disposed = false;
    let disposeInput: (() => void) | null = null;
    let disposeScroll: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let removeViewportListeners: (() => void) | null = null;
    const generation = rendererGenerationRef.current + 1;
    rendererGenerationRef.current = generation;
    const renderer = createTerminalRenderer(
      terminalFontSizePxRef.current,
      cursorBlinkRef.current,
      themeRef.current,
    );
    rendererRef.current = renderer;
    setConnectionState("connecting");

    const measure = (mode: "fit" | "refresh" = "fit") => measureTerminal(renderer, mode);
    // Publishing waits for a real measurement: a pane that has not been laid
    // out yet has nothing to send and nothing to report as ready, and a
    // dynamic-viewport transition is not guaranteed to emit a further resize
    // event once it settles.
    const readyPump = new TerminalMeasurePump();
    const publishReady = (mode: "fit" | "refresh" = "fit") => {
      readyPump.run(
        () => (disposed || rendererRef.current !== renderer ? null : measure(mode)),
        (size) => {
          if (rendererReadyRef.current?.generation !== generation) {
            const ready = { terminalId, generation, renderer, measure };
            rendererReadyRef.current = ready;
            setRendererReady(ready);
          }
          sendResizeRef.current(size);
        },
      );
    };
    let settleTimer: number | null = null;
    let pendingSettleMode: "fit" | "refresh" = "fit";
    const scheduleSettledPublish = (mode: "fit" | "refresh") => {
      pendingSettleMode = pendingSettleMode === "refresh" ? "refresh" : mode;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        const flushMode = pendingSettleMode;
        pendingSettleMode = "fit";
        publishReady(flushMode);
      }, TERMINAL_RESIZE_SETTLE_MS);
    };

    void renderer
      .mount(host)
      .then(() => {
        if (disposed) {
          return;
        }

        renderer.setScrollSensitivity(scrollSensitivityRef.current);
        renderer.setTapFocusHandler(
          !mobileControlsRef.current
            ? null
            : mobileTapTargetRef.current === "command-input"
              ? focusCommandInput
              : focusTerminalKeyboardInput,
        );
        renderer.setMobileTouchSelection(
          mobileControlsRef.current ? mobileLongPressBehaviorRef.current : "off",
          mobileControlsRef.current ? handleMobileTerminalTouch : null,
          mobileTouchSelectionEndpointTimeoutMsRef.current,
        );

        disposeInput = renderer.onInput((data) => {
          sendTerminalInputData(data);
        });
        disposeScroll = renderer.onScroll((lines) => {
          const socket = socketRef.current;
          if (socket?.readyState !== WebSocket.OPEN || lines === 0) {
            return;
          }
          socket.send(
            JSON.stringify({
              type: "scroll",
              direction: lines < 0 ? "up" : "down",
              lines: Math.min(Math.abs(lines), 200),
            }),
          );
          const wasScrolledAway = isTerminalScrolledAwayFromPresent(
            terminalScrollOffsetRef.current,
          );
          terminalScrollOffsetRef.current = advanceTerminalScrollOffset(
            terminalScrollOffsetRef.current,
            lines,
          );
          const isScrolledAway = isTerminalScrolledAwayFromPresent(
            terminalScrollOffsetRef.current,
          );
          if (isScrolledAway !== wasScrolledAway) {
            setScrolledAwayFromPresent(isScrolledAway);
          }
        });

        resizeObserver = new ResizeObserver(() => {
          scheduleSettledPublish("fit");
          if (socketRef.current?.readyState !== WebSocket.OPEN) {
            requestReconnectRef.current("resize");
          }
        });
        resizeObserver.observe(host);
        // The host's ResizeObserver covers most layout changes; the visual viewport
        // (soft keyboard, rotation) can settle without one, so re-fit on it too.
        const refit = () => scheduleSettledPublish("fit");
        window.addEventListener("orientationchange", refit);
        window.visualViewport?.addEventListener("resize", refit);
        removeViewportListeners = () => {
          window.removeEventListener("orientationchange", refit);
          window.visualViewport?.removeEventListener("resize", refit);
        };

        const fontReady = document.fonts?.ready;
        if (fontReady) {
          void fontReady.then(() => {
            if (!disposed) {
              scheduleSettledPublish("refresh");
            }
          });
        }
        // Preload the lazy Nerd Font face; fonts.ready resolves before it loads.
        void document.fonts
          ?.load('13px "JetBrainsMono Nerd Font Mono"', "\uE0B0")
          .then(() => {
            if (!disposed) {
              scheduleSettledPublish("refresh");
            }
          })
          .catch(() => undefined);

        publishReady();
      })
      .catch((error: unknown) => {
        if (disposed) {
          return;
        }
        console.error("failed to mount terminal renderer", error);
        setConnectionState("error");
      });

    return () => {
      disposed = true;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
      readyPump.cancel();
      flushBatchedTerminalInput();
      batchedInputRef.current = emptyTerminalInputBatch();
      clearQueuedTerminalInput();
      disposeInput?.();
      disposeScroll?.();
      resizeObserver?.disconnect();
      removeViewportListeners?.();
      if (rendererReadyRef.current?.generation === generation) {
        rendererReadyRef.current = null;
        setRendererReady(null);
      }
      sendResizeRef.current = () => {};
      renderer.dispose();
      if (rendererRef.current === renderer) {
        rendererRef.current = null;
      }
      host.replaceChildren();
    };
  }, [
    connectionKey,
    cursorBlink,
    createTerminalRenderer,
    clearQueuedTerminalInput,
    flushBatchedTerminalInput,
    focusCommandInput,
    focusTerminalKeyboardInput,
    handleMobileTerminalTouch,
    measureTerminal,
    pane?.terminal_id,
    sendTerminalInputData,
  ]);

  useEffect(() => {
    setAccessibleScreen("");
    const ready = rendererReady;
    const talkBackActive = typeof onAccessibleTextChange === "function";
    if ((!terminalScreenReaderText && !talkBackActive) || !ready) {
      ready?.renderer.setAccessibleScreenListener(null);
      return;
    }

    const { renderer, generation, terminalId } = ready;
    renderer.setAccessibleScreenListener((text) => {
      if (
        rendererRef.current === renderer &&
        rendererGenerationRef.current === generation &&
        terminalIdRef.current === terminalId
      ) {
        if (terminalScreenReaderText) {
          setAccessibleScreen(text);
        }
        onAccessibleTextChange?.(text);
      }
    });
    return () => renderer.setAccessibleScreenListener(null);
  }, [rendererReady, terminalScreenReaderText, onAccessibleTextChange]);

  // Capture URLs printed in the pane (text only) onto the /links page. Each URL is posted once per
  // mount; the bridge ingest is idempotent, so a reload or a second viewer never re-flags a link.
  const linkPaneId = pane?.pane_id ?? null;
  useEffect(() => {
    const ready = rendererReady;
    if (!ready || !linkPaneId || !ready.renderer.setLinkListener) {
      return;
    }
    const { renderer, generation, terminalId } = ready;
    const deduper = new PaneLinkDeduper();
    let supported = true;
    renderer.setLinkListener?.((urls) => {
      if (
        !supported ||
        rendererRef.current !== renderer ||
        rendererGenerationRef.current !== generation ||
        terminalIdRef.current !== terminalId
      ) {
        return;
      }
      const fresh = deduper.fresh(urls);
      if (fresh.length === 0) {
        return;
      }
      deduper.markSent(fresh);
      ingestPaneLinks(httpUrl, linkPaneId, fresh)
        .then((ok) => {
          supported = ok;
        })
        .catch(() => {
          // Best effort: forget these so the next scan retries them.
          deduper.forget(fresh);
        });
    });
    return () => renderer.setLinkListener?.(null);
  }, [rendererReady, linkPaneId, httpUrl]);

  useEffect(() => {
    const terminalId = pane?.terminal_id ?? null;
    const ready = rendererReady;
    if (!terminalId) {
      setConnectionState("idle");
      requestReconnectRef.current = () => {};
      return;
    }
    if (
      !ready ||
      ready.terminalId !== terminalId ||
      rendererReadyRef.current !== ready ||
      rendererRef.current !== ready.renderer
    ) {
      setConnectionState("connecting");
      requestReconnectRef.current = () => {};
      return;
    }

    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let connectTimer: number | null = null;
    let foregroundCoalesceTimer: number | null = null;
    let reconnectAttempts = 0;
    let foregroundFastAttemptsRemaining = 0;
    let attachConflictRetries = 0;
    let lastCloseReason: string | null = null;
    let socketGeneration = 0;
    let socketStartedAt = 0;
    let lastForegroundReconnectAt = Number.NEGATIVE_INFINITY;
    let reconnectStopped = false;
    const reconnectScheduledForSocket = new Set<number>();
    const pendingForegroundReasons = new Set<ReconnectReason>();

    const debugReconnect = (event: string, details: Record<string, unknown> = {}) => {
      if (DEBUG_TERMINAL_RECONNECT) {
        console.debug("terminal reconnect:", event, { terminalId, ...details });
      }
    };

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const clearConnectTimer = () => {
      if (connectTimer !== null) {
        window.clearTimeout(connectTimer);
        connectTimer = null;
      }
    };

    const clearForegroundCoalesceTimer = () => {
      if (foregroundCoalesceTimer !== null) {
        window.clearTimeout(foregroundCoalesceTimer);
        foregroundCoalesceTimer = null;
      }
    };

    const sendResize = (size: TerminalSize) => {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "resize", cols: size.cols, rows: size.rows }));
      }
    };
    sendResizeRef.current = sendResize;

    const closeActiveSocket = () => {
      const current = socket;
      socket = null;
      if (socketRef.current === current) {
        socketRef.current = null;
      }
      current?.close();
    };

    const writeTerminalData = (socketId: number, data: Uint8Array) => {
      if (
        disposed ||
        socketId !== socketGeneration ||
        rendererReadyRef.current?.generation !== ready.generation
      ) {
        return;
      }
      ready.renderer.write(data);
    };

    const connectSocket = (reason: ReconnectReason, connectTimeoutMs: number) => {
      if (disposed || reconnectStopped) {
        return;
      }
      clearConnectTimer();
      const initialSize = ready.measure();
      if (!initialSize) {
        scheduleReconnect("resize");
        return;
      }
      if (socket) {
        closeActiveSocket();
      }
      reconnectScheduledForSocket.clear();
      const currentSocketGeneration = socketGeneration + 1;
      socketGeneration = currentSocketGeneration;
      const nextSocket = new WebSocket(
        terminalSocketUrl(
          wsUrl,
          terminalId,
          initialSize,
          terminalOutputCoalesceMs,
          terminalOutputGzipSupported(),
        ),
      );
      let gzipOutputAcknowledged = false;
      const outputDecoder = createTerminalOutputFrameDecoder(
        (output) => writeTerminalData(currentSocketGeneration, output),
        (error) => {
          lastCloseReason = "terminal output decompression failed";
          debugReconnect("output-decompression-failed", { error });
          if (socket === nextSocket) {
            nextSocket.close();
          }
        },
      );
      socket = nextSocket;
      socketRef.current = nextSocket;
      nextSocket.binaryType = "arraybuffer";
      socketStartedAt = performance.now();
      setConnectionState("connecting");
      debugReconnect("connect_start", { reason, socketGeneration, connectTimeoutMs });
      connectTimer = window.setTimeout(
        () => retryStalledConnect(nextSocket, currentSocketGeneration),
        connectTimeoutMs,
      );

      nextSocket.addEventListener("open", () => {
        if (disposed || socket !== nextSocket || socketGeneration !== currentSocketGeneration) {
          return;
        }
        clearConnectTimer();
        clearReconnectTimer();
        reconnectAttempts = 0;
        foregroundFastAttemptsRemaining = 0;
        reconnectScheduledForSocket.delete(currentSocketGeneration);
        lastCloseReason = null;
        terminalInputBlockedRef.current = false;
        setCloseReason(null);
        terminalAttachCountRef.current += 1;
        setHasAttachedForTerminal(true);
        setConnectionState("attached");
        debugReconnect("open", { socketGeneration: currentSocketGeneration });
        const size = ready.measure();
        if (size) {
          sendResize(size);
        }
        if (autoFocusRef.current && !desktopCommandComposerRef.current) {
          window.setTimeout(() => {
            if (!disposed && socket === nextSocket && autoFocusRef.current &&
                !desktopCommandComposerRef.current) {
              ready.renderer.focus();
            }
          }, 0);
        }
        flushBatchedTerminalInput();
        flushQueuedTerminalInput();
      });
      nextSocket.addEventListener("message", (event) => {
        if (disposed || socket !== nextSocket || socketGeneration !== currentSocketGeneration) {
          return;
        }
        if (typeof event.data === "string") {
          if (isTerminalOutputGzipAcknowledgement(event.data)) {
            gzipOutputAcknowledged = true;
            return;
          }
          lastCloseReason = parseTerminalCloseReason(event.data) ?? lastCloseReason;
          return;
        }
        if (event.data instanceof ArrayBuffer) {
          // Terminal output only flows after a successful daemon attach, so
          // a transient attach-conflict streak is over.
          attachConflictRetries = 0;
          const output = new Uint8Array(event.data);
          if (gzipOutputAcknowledged) {
            void outputDecoder.enqueue(output);
          } else {
            writeTerminalData(currentSocketGeneration, output);
          }
        }
      });
      nextSocket.addEventListener("close", () => {
        outputDecoder.cancel();
        if (disposed || socket !== nextSocket || socketGeneration !== currentSocketGeneration) {
          return;
        }
        clearConnectTimer();
        if (socketRef.current === nextSocket) {
          socketRef.current = null;
        }
        socket = null;
        if (lastCloseReason) {
          console.warn("terminal websocket closed", lastCloseReason);
        }
        if (isTerminalKickClearStateClose(lastCloseReason)) {
          // Operator asked this device to forget its saved panes. Reconnecting
          // is still allowed, but from a clean slate, so reload after clearing.
          void clearSavedPaneState().finally(() => window.location.reload());
          return;
        }
        if (
          isTerminalAttachConflictClose(lastCloseReason) &&
          attachConflictRetries < MAX_TERMINAL_ATTACH_CONFLICT_RETRIES
        ) {
          // Usually a bridge restart or reattach racing the daemon's cleanup
          // of the previous connection; retry briefly before concluding a
          // genuine external client holds the attach.
          attachConflictRetries += 1;
          debugReconnect("attach-conflict-retry", { attempt: attachConflictRetries });
          scheduleSocketReconnect("close", currentSocketGeneration);
          return;
        }
        if (isNonRetryableTerminalClose(lastCloseReason)) {
          reconnectStopped = true;
          terminalInputBlockedRef.current = true;
          clearReconnectTimer();
          clearQueuedTerminalInput();
          setCloseReason(lastCloseReason);
          setConnectionState("closed");
          return;
        }
        scheduleSocketReconnect("close", currentSocketGeneration);
      });
      nextSocket.addEventListener("error", () => {
        if (disposed || socket !== nextSocket || socketGeneration !== currentSocketGeneration) {
          return;
        }
        clearConnectTimer();
        debugReconnect("error", { socketGeneration: currentSocketGeneration });
        scheduleSocketReconnect("error", currentSocketGeneration);
        nextSocket.close();
      });
    };

    const scheduleConnect = (
      reason: ReconnectReason,
      mode: TerminalReconnectMode,
      immediate: boolean,
    ) => {
      if (disposed || reconnectStopped) {
        return;
      }
      if (reconnectTimer !== null) {
        if (!immediate) {
          return;
        }
        clearReconnectTimer();
      }
      const policy = terminalReconnectPolicy({
        attempt: reconnectAttempts,
        mode,
        immediate,
        foregroundFastAttemptsRemaining,
      });
      reconnectAttempts = policy.nextAttempt;
      foregroundFastAttemptsRemaining = policy.nextForegroundFastAttemptsRemaining;
      setConnectionState("connecting");
      debugReconnect("scheduled", {
        reason,
        mode,
        delayMs: policy.delayMs,
        connectTimeoutMs: policy.connectTimeoutMs,
      });
      const run = () => {
        reconnectTimer = null;
        connectSocket(reason, policy.connectTimeoutMs);
      };
      if (policy.delayMs === 0) {
        run();
        return;
      }
      reconnectTimer = window.setTimeout(run, policy.delayMs);
    };

    function scheduleReconnect(reason: ReconnectReason) {
      const mode: TerminalReconnectMode =
        foregroundFastAttemptsRemaining > 0 ? "foreground" : "normal";
      scheduleConnect(reason, mode, false);
    }

    function scheduleSocketReconnect(reason: ReconnectReason, socketId: number) {
      if (reconnectScheduledForSocket.has(socketId)) {
        return;
      }
      reconnectScheduledForSocket.add(socketId);
      scheduleReconnect(reason);
    }

    function retryStalledConnect(stalledSocket: WebSocket, socketId: number) {
      if (
        disposed ||
        socket !== stalledSocket ||
        socketGeneration !== socketId ||
        stalledSocket.readyState !== WebSocket.CONNECTING
      ) {
        return;
      }
      debugReconnect("stalled", { socketGeneration: socketId });
      socket = null;
      if (socketRef.current === stalledSocket) {
        socketRef.current = null;
      }
      stalledSocket.close();
      scheduleSocketReconnect("stalled", socketId);
    }

    const processForegroundReconnect = (reason: ReconnectReason) => {
      if (reconnectStopped) {
        return;
      }
      const now = performance.now();
      lastForegroundReconnectAt = now;
      const reasons = Array.from(pendingForegroundReasons);
      pendingForegroundReasons.clear();
      debugReconnect("signal", { reason, reasons });
      const currentSocket = socket;
      if (currentSocket?.readyState === WebSocket.OPEN) {
        const size = ready.measure("refresh");
        if (size) {
          sendResize(size);
        }
        return;
      }
      if (
        currentSocket?.readyState === WebSocket.CONNECTING &&
        now - socketStartedAt < TERMINAL_FOREGROUND_CONNECT_TIMEOUT_MS
      ) {
        const socketId = socketGeneration;
        const remainingMs = Math.max(1, TERMINAL_FOREGROUND_CONNECT_TIMEOUT_MS - (now - socketStartedAt));
        clearConnectTimer();
        connectTimer = window.setTimeout(
          () => retryStalledConnect(currentSocket, socketId),
          remainingMs,
        );
        return;
      }
      reconnectAttempts = 0;
      foregroundFastAttemptsRemaining = TERMINAL_FOREGROUND_FAST_ATTEMPTS;
      clearReconnectTimer();
      if (currentSocket) {
        closeActiveSocket();
      }
      scheduleConnect(reason, "foreground", true);
    };

    const requestForegroundReconnect = (reason: ReconnectReason) => {
      if (reconnectStopped) {
        return;
      }
      pendingForegroundReasons.add(reason);
      const now = performance.now();
      const remainingCoalesceMs =
        TERMINAL_FOREGROUND_SIGNAL_COALESCE_MS - (now - lastForegroundReconnectAt);
      if (remainingCoalesceMs > 0) {
        debugReconnect("signal_coalesced", { reason });
        if (foregroundCoalesceTimer === null) {
          foregroundCoalesceTimer = window.setTimeout(() => {
            foregroundCoalesceTimer = null;
            processForegroundReconnect(reason);
          }, remainingCoalesceMs);
        }
        return;
      }
      clearForegroundCoalesceTimer();
      processForegroundReconnect(reason);
    };

    const requestReconnect = (reason: ReconnectReason) => {
      if (reconnectStopped) {
        return;
      }
      if (reason === "resume" || reason === "visible" || reason === "online") {
        requestForegroundReconnect(reason);
        return;
      }
      if (reason === "resize") {
        if (socket?.readyState === WebSocket.OPEN) {
          const size = ready.measure("refresh");
          if (size) {
            sendResize(size);
          }
          return;
        }
        if (socket?.readyState === WebSocket.CONNECTING) {
          return;
        }
        scheduleReconnect(reason);
        return;
      }
      scheduleConnect(reason, "normal", reason === "initial" || reason === "manual");
    };

    requestReconnectRef.current = requestReconnect;
    const removeNativeResumeHandler = addNativeResumeHandler(() => requestReconnect("resume"));
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        requestReconnect("visible");
      }
    };
    const handleOnline = () => requestReconnect("online");
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    requestReconnect("initial");

    return () => {
      disposed = true;
      removeNativeResumeHandler();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      requestReconnectRef.current = () => {};
      flushBatchedTerminalInput();
      batchedInputRef.current = emptyTerminalInputBatch();
      clearReconnectTimer();
      clearConnectTimer();
      clearForegroundCoalesceTimer();
      closeActiveSocket();
      sendResizeRef.current = () => {};
    };
  }, [
    connectionKey,
    clearQueuedTerminalInput,
    flushBatchedTerminalInput,
    flushQueuedTerminalInput,
    pane?.terminal_id,
    rendererReady,
    terminalOutputCoalesceMs,
    wsUrl,
  ]);

  // Wait for React to enable the composer after attach before focusing it.
  // Selection changes alone must not override a direct click into a split terminal.
  useEffect(() => {
    if (connectionState === "attached" && autoFocusRef.current &&
        desktopCommandComposerRef.current && !mobileControlsRef.current) {
      if (terminalAttachCountRef.current === 1 || !hostRef.current?.contains(document.activeElement)) {
        focusCommandInput();
      }
    }
  }, [connectionState, focusCommandInput]);

  useEffect(() => {
    if (resumeToken > 0) {
      requestReconnectRef.current("resume");
    }
  }, [resumeToken]);

  useEffect(() => {
    let overlayTimer: number | null = null;
    if (!pane || connectionState === "idle" || connectionState === "attached") {
      setShowConnectionOverlay(false);
      return;
    }
    const overlayDelayMs = terminalConnectionOverlayDelayMs(
      connectionState,
      hasAttachedForTerminal || delayConnectingOverlayRef.current,
    );
    if (overlayDelayMs > 0) {
      setShowConnectionOverlay(false);
      overlayTimer = window.setTimeout(() => {
        setShowConnectionOverlay(true);
      }, overlayDelayMs);
      return () => {
        if (overlayTimer !== null) {
          window.clearTimeout(overlayTimer);
        }
      };
    }
    setShowConnectionOverlay(true);
    return () => {
      if (overlayTimer !== null) {
        window.clearTimeout(overlayTimer);
      }
    };
  }, [connectionState, hasAttachedForTerminal, pane?.terminal_id]);

  useEffect(() => {
    rendererRef.current?.setTapFocusHandler(
      !mobileControls
        ? null
        : mobileTapTarget === "command-input"
          ? focusCommandInput
          : focusTerminalKeyboardInput,
    );
  }, [focusCommandInput, focusTerminalKeyboardInput, mobileControls, mobileTapTarget]);

  useEffect(() => {
    rendererRef.current?.setMobileTouchSelection(
      mobileControls ? mobileLongPressBehavior : "off",
      mobileControls ? handleMobileTerminalTouch : null,
      mobileTouchSelectionEndpointTimeoutMs,
    );
  }, [
    handleMobileTerminalTouch,
    mobileControls,
    mobileLongPressBehavior,
    mobileTouchSelectionEndpointTimeoutMs,
  ]);

  useEffect(() => {
    const size = rendererRef.current?.setFontSize(terminalFontSizePx);
    if (size) {
      sendResizeRef.current(size);
    }
  }, [terminalFontSizePx]);

  useEffect(() => {
    setMobileSelectionAction(null);
    rendererRef.current?.clearSelection();
  }, [connectionKey, pane?.terminal_id]);

  useEffect(() => {
    return () => {
      if (uploadStatusTimerRef.current !== null) {
        window.clearTimeout(uploadStatusTimerRef.current);
        uploadStatusTimerRef.current = null;
      }
      resolveUploadConflict(false, false);
    };
  }, []);

  useEffect(() => {
    if (refitToken === 0) {
      return;
    }
    resizeTerminal("refresh");
  }, [refitToken, resizeTerminal]);

  useEffect(() => {
    const terminalId = pane?.terminal_id ?? null;
    if (!mobileControls || !terminalId || rendererReady?.terminalId !== terminalId) {
      return;
    }
    const refit = () => {
      resizeTerminal("refresh");
    };
    const frame = window.requestAnimationFrame(refit);
    const timers = [80, 280, 520].map((delay) => window.setTimeout(refit, delay));
    return () => {
      window.cancelAnimationFrame(frame);
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, [mobileControls, pane?.terminal_id, rendererReady, resizeTerminal]);

  useEffect(() => {
    if (!mobileControls) {
      return;
    }
    // httpUrl() throws while the bridge runtime hasn't connected yet, which
    // happens routinely on first mount — don't let that escape the effect.
    let url: string;
    try {
      url = httpUrl("/api/mobile-mode");
    } catch {
      return;
    }
    let cancelled = false;
    fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))
      .then((payload) => {
        if (cancelled) {
          return;
        }
        // A failed read says nothing either way, so it also clears an "unsupported" left over
        // from the bridge this view was showing before.
        const status = parseMobileModeStatus(payload);
        setMobileModeSupported(status.supported);
        if (status.active !== null) {
          setMobileModeActive(status.active);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMobileModeSupported(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mobileControls, httpUrl]);

  const toggleMobileMode = useCallback(() => {
    let url: string;
    try {
      url = httpUrl("/api/mobile-mode");
    } catch {
      return;
    }
    fetch(url, { method: "POST" })
      .then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))
      .then((payload) => {
        const active = payload ? parseMobileModeStatus(payload).active : null;
        if (active !== null) {
          setMobileModeActive(active);
        }
      })
      .catch(() => {});
  }, [httpUrl]);

  const uploadDisabled = !pane || uploading;

  const closeMobileSelectionActions = () => {
    setMobileSelectionAction(null);
    rendererRef.current?.clearSelection();
  };

  const openSelectionUrl = () => {
    if (!mobileSelectionAction) {
      return;
    }
    const url = openableHttpUrl(mobileSelectionAction.url);
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      void copyText(mobileSelectionAction.text, "Copied selection");
    }
    closeMobileSelectionActions();
  };

  const copySelectionText = (text: string, successMessage: string) => {
    closeMobileSelectionActions();
    void copyText(text, successMessage);
  };

  const openFilePicker = () => {
    if (!uploadDisabled) {
      fileInputRef.current?.click();
    }
  };

  const confirmUploadReplace = (error: UploadConflictError) =>
    new Promise<boolean>((resolve) => {
      const next = { name: error.name, path: error.path, resolve };
      uploadConflictRef.current = next;
      setUploadConflict(next);
    });

  function resolveUploadConflict(replace: boolean, updateState = true) {
    const pending = uploadConflictRef.current;
    uploadConflictRef.current = null;
    if (updateState) {
      setUploadConflict(null);
    }
    pending?.resolve(replace);
  }

  function confirmUploadConflictReplace() {
    resolveUploadConflict(true);
    focusPreferredInput();
  }

  const uploadAndInsert = async (files: UploadCandidate[]) => {
    if (files.length === 0 || !pane) {
      if (files.length > 0) {
        showUploadStatus("No pane selected", 3000);
      }
      return;
    }
    if (uploadInFlightRef.current) {
      showUploadStatus("Upload already in progress", 2500);
      return;
    }
    uploadInFlightRef.current = true;
    setUploading(true);
    const uploadConnectionKey = connectionKey;
    const uploadTerminalId = pane.terminal_id;
    const uploadFiles = files.slice(0, MAX_UPLOAD_FILES);
    const skippedCount = files.length - uploadFiles.length;
    showUploadStatus(
      `Uploading ${uploadFiles.length} file${uploadFiles.length === 1 ? "" : "s"}${
        skippedCount > 0 ? `; skipping ${skippedCount}` : ""
      }`,
    );
    try {
      const uploaded: UploadedFile[] = [];
      for (const file of uploadFiles) {
        uploaded.push(
          await uploadWithOverwritePrompt(
            httpUrl,
            file,
            autoRenameUploadConflicts,
            confirmUploadReplace,
          ),
        );
      }
      if (
        connectionKeyRef.current !== uploadConnectionKey ||
        terminalIdRef.current !== uploadTerminalId
      ) {
        showUploadStatus("Upload completed after terminal changed", 3000);
        return;
      }
      if (uploaded.length > 0) {
        if (enqueueTerminalInput([uploaded.map((file) => shellQuote(file.path)).join(" ")])) {
          showUploadStatus(
            `Uploaded ${uploaded.length} file${uploaded.length === 1 ? "" : "s"}${
              skippedCount > 0 ? `; skipped ${skippedCount}` : ""
            }`,
            2500,
          );
        }
      } else {
        showUploadStatus(null);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      showUploadStatus(message, 4500);
    } finally {
      uploadInFlightRef.current = false;
      setUploading(false);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLElement>) => {
    const files = uploadCandidatesFromClipboard(event.clipboardData);
    if (files.length === 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void uploadAndInsert(files);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    const files = uploadCandidatesFromFileList(event.dataTransfer.files);
    if (files.length === 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void uploadAndInsert(files);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = uploadCandidatesFromFileList(event.target.files);
    event.target.value = "";
    if (files.length === 0) {
      showUploadStatus("No file selected", 2000);
      return;
    }
    showUploadStatus(`Selected ${files.length} file${files.length === 1 ? "" : "s"}`);
    void uploadAndInsert(files);
  };

  const enqueueTerminalInput = (parts: string[]) => {
    if (terminalInputBlockedRef.current) {
      showUploadStatus("Terminal detached", 2500);
      return false;
    }
    const filteredParts = parts.filter((part) => part.length > 0);
    if (filteredParts.length === 0) {
      return false;
    }
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      showUploadStatus("Not connected; nothing was sent.", 6000);
      return false;
    }
    inputQueueRef.current.push(...filteredParts);
    flushQueuedTerminalInput();
    return true;
  };

  // Composer text goes out as a bracketed paste when the pane has asked for it:
  // an agent TUI otherwise keeps only the tail of a large raw burst.
  const deliverCommand = (command: string, suffix: string[]) => {
    const plan = planComposerDelivery(
      command,
      suffix,
      rendererRef.current?.hasBracketedPaste?.() ?? false,
    );
    if (plan.warning) {
      showUploadStatus(plan.warning, 5000);
    }
    return enqueueTerminalInput(plan.parts);
  };

  const showCommandControls = mobileControls || desktopCommandComposer;

  return (
    <section
      ref={stageRef}
      className="terminal-stage"
      aria-label={accessibilityLabel}
      aria-current={selected ? "true" : undefined}
      onDragOverCapture={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
        }
      }}
      onDropCapture={handleDrop}
      onPasteCapture={handlePaste}
    >
      <div ref={hostRef} className="terminal-host" />
      {pane && terminalScreenReaderText ? (
        <div
          className="terminal-accessible-screen sr-only"
          role="region"
          tabIndex={-1}
          aria-label={`${accessibilityLabel} screen contents`}
          aria-live="off"
        >
          {accessibleScreen}
        </div>
      ) : null}
      <input
        ref={fileInputRef}
        className="terminal-file-input"
        id={uploadInputId}
        type="file"
        multiple
        disabled={uploadDisabled}
        onChange={handleFileInput}
      />
      {!pane ? <div className="terminal-overlay">No panes available</div> : null}
      {pane && showConnectionOverlay && connectionState !== "attached" ? (
        <div className="terminal-overlay">
          {terminalConnectionCopy(connectionState, closeReason, hasAttachedForTerminal)}
        </div>
      ) : null}
      {pane && (
        <div className="terminal-connection-panel">
          <TerminalViewersCard terminalId={pane.terminal_id} httpUrl={httpUrl} />
        </div>
      )}
      {scrolledAwayFromPresent ? (
        <button className="terminal-jump-to-present" type="button" onClick={jumpToTerminalPresent}>
          <ChevronsDown size={14} aria-hidden="true" />
          <span className="terminal-jump-to-present-label">Jump to present</span>
        </button>
      ) : null}
      {uploadStatus ? (
        <div className="terminal-upload-status" role="status" aria-live="polite">
          {uploadStatus}
        </div>
      ) : null}
      {!mobileControls ? (
        <button
          className="terminal-upload-fab"
          type="button"
          aria-label="Upload file"
          title="Upload file"
          disabled={uploadDisabled}
          onClick={openFilePicker}
        >
          <Paperclip size={16} />
        </button>
      ) : null}
      {showCommandControls && pane ? (
        <TerminalCommandControls
          key={JSON.stringify([bridgeId, pane.pane_id])}
          bridgeId={bridgeId}
          paneId={pane.pane_id}
          terminalId={pane?.terminal_id ?? null}
          commandInputRef={mobileCommandInputRef}
          disabled={!pane || connectionState !== "attached"}
          uploadDisabled={uploadDisabled}
          expandingInput={mobileControls ? mobileCommandExpandingInput : true}
          enterNewline={mobileControls ? mobileCommandEnterNewline : desktopCommandEnterNewline}
          voiceSubmitEnabled={voiceSubmitEnabled}
          mobileControls={mobileControls}
          mobileFocusAfterSubmit={mobileCommandFocusAfterSubmit}
          controlsScalePercent={mobileControls ? mobileControlsScalePercent : 100}
          compactControls={mobileCompactControls}
          onCompactControlsChange={onMobileCompactControlsChange}
          mobileModeActive={mobileModeActive}
          onToggleMobileMode={mobileModeSupported ? toggleMobileMode : undefined}
          onControlsHeightChange={setCommandControlsHeight}
          onInput={sendTerminalInputData}
          onTerminalFocus={() => rendererRef.current?.focusTextInput()}
          onUpload={openFilePicker}
          onStageCommand={(command) => deliverCommand(command, [])}
          onSubmitCommand={(command) => deliverCommand(command, ["\r"])}
          onFollowOnCommand={(command) => deliverCommand(command, [FOLLOW_ON_KEY])}
          onNextAgentPane={onNextAgentPane}
          pinned={pinned}
          onPaneCycle={onPaneCycle}
          onPaneCycleModeToggle={onPaneCycleModeToggle}
          paneCycleMode={paneCycleMode}
          onPrevAgentPane={onPrevAgentPane}
        />
      ) : null}
      {mobileSelectionAction ? (
        <MobileSelectionActions
          action={mobileSelectionAction}
          onOpen={openSelectionUrl}
          onCopyUrl={() => copySelectionText(mobileSelectionAction.url, "Copied URL")}
          onCopyText={() => copySelectionText(mobileSelectionAction.text, "Copied selection")}
          onClose={closeMobileSelectionActions}
        />
      ) : null}
      {uploadConflict ? (
        <ConfirmDialog
          title="Replace uploaded file?"
          message={uploadConflictMessage(uploadConflict)}
          confirmLabel="Replace"
          onCancel={() => resolveUploadConflict(false)}
          onConfirm={confirmUploadConflictReplace}
        />
      ) : null}
    </section>
  );
}

function MobileSelectionActions({
  action,
  onOpen,
  onCopyUrl,
  onCopyText,
  onClose,
}: {
  action: MobileSelectionAction;
  onOpen: () => void;
  onCopyUrl: () => void;
  onCopyText: () => void;
  onClose: () => void;
}) {
  const canCopyTextSeparately = action.text !== action.url;
  const stopInteraction = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
  };
  return (
    <div
      className="terminal-selection-sheet"
      role="dialog"
      aria-label="Selected URL actions"
      onPointerDown={stopInteraction}
      onPointerUp={stopInteraction}
      onTouchStart={stopInteraction}
      onTouchEnd={stopInteraction}
      onMouseDown={stopInteraction}
      onMouseUp={stopInteraction}
      onClick={stopInteraction}
    >
      <div className="terminal-selection-url mono">{action.url}</div>
      <div className="terminal-selection-actions">
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          <ExternalLink size={15} />
          Open
        </button>
        <button type="button" className="btn" onClick={onCopyUrl}>
          <Link size={15} />
          Copy URL
        </button>
        {canCopyTextSeparately ? (
          <button type="button" className="btn" onClick={onCopyText}>
            <Copy size={15} />
            Copy text
          </button>
        ) : null}
        <button type="button" className="icon-btn" aria-label="Close" title="Close" onClick={onClose}>
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

// Flight-recorder beacon for the voice-stage refocus: two frames after the
// programmatic focus(), record whether the fresh box still owns focus and how
// tall the visual viewport is (a keyboard-up phone shrinks it). Lets a phone
// test tell "caret present, keyboard gone" from "no focus" without a device
// debugger.
function beaconFocusAfterStage(node: HTMLElement) {
  const frame = (cb: () => void) =>
    typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : setTimeout(cb, 0);
  frame(() =>
    frame(() => {
      const active = document.activeElement === node ? 1 : 0;
      const vvh = Math.round(window.visualViewport?.height ?? 0);
      logClientEvent("focus-after-stage", `active=${active} vvh=${vvh}`);
    }),
  );
}

const DIRECT_TERMINAL_KEYS = MOBILE_TERMINAL_SPECIAL_KEYS.filter((key) =>
  ["backspace", "arrow-left", "arrow-up", "arrow-down", "arrow-right", "enter"].includes(key.id),
);
const MORE_TERMINAL_KEYS = MOBILE_TERMINAL_SPECIAL_KEYS.filter((key) =>
  ["home", "end", "delete", "page-up", "page-down"].includes(key.id),
);
type MobileTerminalModifier = (typeof MOBILE_TERMINAL_MODIFIERS)[number]["id"];

/** Keeps terminal command drafts and mobile direct or composed keys independent. */
export function TerminalCommandControls({
  bridgeId,
  paneId,
  terminalId = null,
  commandInputRef,
  disabled,
  uploadDisabled,
  expandingInput,
  enterNewline,
  mobileControls,
  mobileFocusAfterSubmit = false,
  controlsScalePercent,
  compactControls,
  onCompactControlsChange,
  mobileModeActive,
  onToggleMobileMode,
  onControlsHeightChange,
  onInput,
  onTerminalFocus,
  onUpload,
  onStageCommand,
  onSubmitCommand,
  onFollowOnCommand,
  onNextAgentPane,
  onPrevAgentPane,
  pinned,
  onPaneCycle,
  onPaneCycleModeToggle,
  paneCycleMode,
  voiceSubmitEnabled = true,
}: {
  bridgeId: string;
  paneId: string;
  terminalId?: string | null;
  commandInputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  disabled: boolean;
  uploadDisabled: boolean;
  expandingInput: boolean;
  enterNewline: boolean;
  mobileControls: boolean;
  mobileFocusAfterSubmit?: boolean;
  controlsScalePercent: number;
  compactControls: boolean;
  onCompactControlsChange: (compact: boolean) => void;
  mobileModeActive: boolean;
  /** Omitted when the bridge has no statusline flag to flip (a herdr machine remote). */
  onToggleMobileMode?: () => void;
  onControlsHeightChange: (heightPx: number | null) => void;
  onInput: (data: string) => void;
  onTerminalFocus: () => void;
  onUpload: () => void;
  /** Each returns false when nothing was sent (and says why), so the draft is kept. */
  onStageCommand: (command: string) => boolean;
  onSubmitCommand: (command: string) => boolean;
  /** Submit the composer text as a follow-on (Pi's Alt-Enter) instead of a plain Enter steer. */
  onFollowOnCommand?: (command: string) => boolean;
  onNextAgentPane: () => void;
  onPrevAgentPane: () => void;
  pinned: boolean;
  onPaneCycle: (direction: "next" | "prev") => void;
  onPaneCycleModeToggle: () => void;
  paneCycleMode: "pin" | "all";
  /** User-facing voice-submit switch; gates the parlay-input mount + eval flag. */
  voiceSubmitEnabled?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const phoneLayout = usePhoneLayout();
  const nextAgentSide = useNextAgentSide();
  const [value, setValue] = useCommandDraft(bridgeId, paneId);
  // Keep this deadline outside the keyed field so it survives input replacement.
  const compositionGuardUntilRef = useRef(0);
  const composingRef = useRef(false);
  const seenSubmitRequestsRef = useRef<Set<string> | null>(null);
  const pendingSubmitRef = useRef<CommandSubmitSignal | null>(null);
  const acceptedValueRef = useRef(value);
  useLayoutEffect(() => {
    acceptedValueRef.current = value;
  }, [value]);
  const [fieldKey, setFieldKey] = useState(0);
  const focusAfterSubmitRef = useRef(false);
  const beaconFocusAfterRef = useRef(false);
  const [moreKeysOpen, setMoreKeysOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerModifiers, setComposerModifiers] = useState<MobileTerminalModifier[]>([]);
  const [composerKey, setComposerKey] = useState<MobileTerminalChordKey | null>(null);
  const [printableKey, setPrintableKey] = useState("");
  const setCommandInputNode = (node: HTMLInputElement | HTMLTextAreaElement | null) => {
    commandInputRef.current = node;
  };
  const clearCommandInput = () => {
    compositionGuardUntilRef.current = performance.now() + 250;
    acceptedValueRef.current = "";
    setValue("");
    const node = commandInputRef.current;
    if (node) {
      node.value = "";
      node.defaultValue = "";
    }
    setFieldKey((key) => key + 1);
  };
  // Tap cycles panes; hold toggles which pool it cycles through.
  const paneCyclePress = useLongPress(onPaneCycleModeToggle, () => onPaneCycle("next"));
  // `keepDictating`: the voice ender is spoken mid-dictation, so the fresh box must keep
  // focus (and the keyboard) regardless of the "Focus command input after Send" pref.
  const submit = (keepDictating = false) => {
    focusAfterSubmitRef.current = keepDictating || !mobileControls || mobileFocusAfterSubmit;
    beaconFocusAfterRef.current = keepDictating;
    // Read the live element, not just render-scoped state: a voice-ender
    // submit stages stripped text into the box synchronously just before the
    // bridge broadcast returns, and the React re-render may not have flushed
    // yet. The node always mirrors the displayed buffer (see submitVoiceEnder
    // and clearCommandInput), so preferring it is race-free on every path.
    const command = commandInputRef.current?.value ?? value;
    // Clear only once the text is on its way: a refused send keeps the draft.
    if (onSubmitCommand(command) !== false) {
      clearCommandInput();
    }
  };
  const followOn = () => {
    if (!onFollowOnCommand) {
      return;
    }
    focusAfterSubmitRef.current = !mobileControls || mobileFocusAfterSubmit;
    // Read the live node for the same race-free reason as submit().
    const command = commandInputRef.current?.value ?? value;
    if (onFollowOnCommand(command) !== false) {
      clearCommandInput();
    }
  };
  const stage = () => {
    if (value.length === 0) {
      return;
    }
    const command = value;
    if (onStageCommand(command) === false) {
      return;
    }
    clearCommandInput();
    if (!mobileControls) {
      onTerminalFocus();
    }
  };
  // Voice stage (mode:'stage'): the ender word lands the dictated draft in the
  // pane without the trailing Enter, so the user submits it themselves. Read
  // the live node exactly like submit() (a voice stage writes the stripped text
  // synchronously just before the broadcast returns). Always refocus the
  // fresh box, regardless of the "Focus command input after Send" pref: the
  // ender word is spoken mid-dictation, so losing focus here drops the cursor
  // and keyboard. The pref still governs the manual Send/Stage buttons.
  const stageLive = () => {
    focusAfterSubmitRef.current = true;
    beaconFocusAfterRef.current = true;
    const command = commandInputRef.current?.value ?? value;
    if (onStageCommand(command) !== false) {
      clearCommandInput();
    }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;
  const stageLiveRef = useRef(stageLive);
  stageLiveRef.current = stageLive;
  const scopeRef = useRef({ paneId, terminalId, disabled });
  scopeRef.current = { paneId, terminalId, disabled };
  const evaluateSubmitSignal = useCallback((signal: CommandSubmitSignal) => {
    if (seenSubmitRequestsRef.current === null) {
      seenSubmitRequestsRef.current = new Set();
    }
    const seen = seenSubmitRequestsRef.current;
    const scope = scopeRef.current;
    const decision = decideCommandSubmit(
      {
        signal,
        paneId: scope.paneId,
        terminalId: scope.terminalId ?? null,
        disabled: scope.disabled,
        composing: composingRef.current,
        draft: acceptedValueRef.current,
        nowMs: Date.now(),
      },
      seen,
    );
    if (decision === "wrong-pane" || decision === "composing") {
      if (decision === "composing") {
        pendingSubmitRef.current = signal;
      } else {
        logClientEvent("submit-dropped", decision);
      }
      return;
    }
    noteCommandSubmitSeen(seen, signal.request_id);
    if (decision === "submit") {
      pendingSubmitRef.current = null;
      logClientEvent("submit-fired", signal.source);
      if (signal.mode === "stage") {
        stageLiveRef.current();
      } else {
        submitRef.current(signal.source === VOICE_ENDER_SOURCE);
      }
    } else {
      // duplicate/stale/not-ready/empty: noted above so a retry is ignored,
      // and the box keeps its text for a manual Send. Stale carries the
      // signal age so clock skew (phone vs bridge) reads apart from a slow
      // broadcast.
      const detail =
        decision === "stale" ? `stale ageMs=${Date.now() - signal.ts}` : decision;
      logClientEvent("submit-dropped", detail);
    }
  }, []);
  useEffect(() => subscribeCommandSubmitRequests(evaluateSubmitSignal), [
    evaluateSubmitSignal,
  ]);
  // Voice line-ender trigger (task-ayazf): parlay-input already stripped the
  // ender tail and re-verified it against the live buffer before firing
  // onSubmit. Stage the remainder synchronously — draft state, guard ref,
  // and DOM node — then hand off through the live bridge path
  // (POST /api/command-submit -> herdr_web.command_submit_requested) so the
  // shared decideCommandSubmit guard (wrong-pane/duplicate/stale/composing/
  // empty) applies. The request carries mode:'stage', so the broadcast
  // listener writes the text and leaves the Enter to the user. Never act on
  // the box directly here: the broadcast listener owns it, and it reads
  // acceptedValueRef + the live node.
  const submitVoiceEnder = (text: string) => {
    acceptedValueRef.current = text;
    setValue(text);
    const node = commandInputRef.current;
    if (node) {
      node.value = text;
    }
    // Submit attempt trace (task-gu0ka signal 5): the onSubmit payload
    // (length — the stripped text itself is traced as ender-match by
    // ParlayInput) plus the bridge answer on every POST. The guard verdict
    // on every drop is logged by the broadcast listener below
    // (submit-fired / submit-dropped with the decideCommandSubmit reason).
    const requestId = randomId();
    const payloadLen = text.length;
    void postVoiceCommandSubmit(fetch, {
      paneId,
      terminalId: terminalId ?? null,
      requestId,
      source: VOICE_ENDER_SOURCE,
      mode: VOICE_ENDER_SUBMIT_MODE,
    })
      .then((answer) => {
        logClientEvent(
          "submit-ack",
          `req=${requestId} status=200 echo=${answer.request_id === requestId ? "ok" : "mismatch"} len=${payloadLen}`,
        );
      })
      .catch((error: unknown) => {
        // Leave the stripped text in the box so a manual Send still works.
        const digits =
          error instanceof Error ? error.message.replace(/[^0-9]/g, "").slice(0, 3) : "";
        logClientEvent(
          "submit-ack",
          `req=${requestId} status=${digits || "network"} len=${payloadLen}`,
        );
        logClientEvent("submit-dropped", "bridge-post-failed");
        console.debug("voice-ender bridge submit failed:", error);
      });
  };
  const onCommandCompositionStart = () => {
    composingRef.current = true;
  };
  const onCommandCompositionEnd = () => {
    composingRef.current = false;
    const pending = pendingSubmitRef.current;
    pendingSubmitRef.current = null;
    if (pending) {
      evaluateSubmitSignal(pending);
    }
  };
  const resetMobileTerminalComposer = () => {
    setComposerOpen(false);
    setComposerModifiers([]);
    setComposerKey(null);
    setPrintableKey("");
  };
  const toggleComposerModifier = (modifier: MobileTerminalModifier) => {
    setComposerModifiers((current) =>
      current.includes(modifier)
        ? current.filter((candidate) => candidate !== modifier)
        : [...current, modifier],
    );
  };
  const composerChordLabel = composerKey
    ? formatMobileTerminalChord(composerKey, composerModifiers)
    : null;
  const toggleMobileTerminalComposer = () => {
    if (composerOpen) {
      resetMobileTerminalComposer();
    } else {
      setComposerOpen(true);
    }
  };
  const sendMobileTerminalChord = () => {
    if (disabled || !composerKey) {
      return;
    }
    onInput(encodeMobileTerminalChord(composerKey, composerModifiers));
    resetMobileTerminalComposer();
  };
  const chooseComposerKey = (key: MobileTerminalChordKey, modifiers: MobileTerminalModifier[] = []) => {
    const deselect = composerKey?.id === key.id;
    setComposerKey(deselect ? null : key);
    setPrintableKey("");
    if (!deselect && modifiers.length > 0) {
      setComposerModifiers((current) => [...new Set([...current, ...modifiers])]);
    }
  };
  const renderSharedKey = (key: MobileTerminalChordKey, repeat: boolean) => composerOpen ? (
    <button key={key.id} className="term-key" type="button"
      aria-label={`Use ${key.name} key`} aria-pressed={composerKey?.id === key.id}
      data-active={composerKey?.id === key.id ? "true" : "false"}
      disabled={disabled} onPointerDown={preserveTouchInputFocus}
      onClick={() => chooseComposerKey(key)}>
      {key.label}
    </button>
  ) : (
    <MobileTerminalKeyButton key={key.id} terminalKey={key} disabled={disabled}
      repeat={repeat} onInput={onInput} />
  );
  const attachQuickKeyScrollHints = useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      return;
    }
    const updateScrollHints = () => {
      node.dataset.scrollLeft = String(node.scrollLeft > 1);
      node.dataset.scrollRight = String(node.scrollWidth - node.clientWidth - node.scrollLeft > 1);
    };
    const observer = window.ResizeObserver ? new ResizeObserver(updateScrollHints) : null;
    observer?.observe(node);
    node.addEventListener("scroll", updateScrollHints, { passive: true });
    window.addEventListener("resize", updateScrollHints);
    updateScrollHints();
    return () => {
      observer?.disconnect();
      node.removeEventListener("scroll", updateScrollHints);
      window.removeEventListener("resize", updateScrollHints);
    };
  }, []);

  useLayoutEffect(() => {
    const node = commandInputRef.current;
    if (fieldKey > 0 && node) {
      node.value = "";
      node.defaultValue = "";
      if (focusAfterSubmitRef.current) {
        focusAfterSubmitRef.current = false;
        node.focus();
        if (beaconFocusAfterRef.current) {
          beaconFocusAfterRef.current = false;
          beaconFocusAfterStage(node);
        }
      }
    }
  }, [commandInputRef, fieldKey]);

  useLayoutEffect(() => {
    if (expandingInput) {
      autosizeMobileCommandTextarea(commandInputRef.current);
    }
  }, [commandInputRef, controlsScalePercent, expandingInput, fieldKey, value]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) {
      onControlsHeightChange(null);
      return;
    }
    const report = () => onControlsHeightChange(root.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", report);
      return () => {
        window.removeEventListener("resize", report);
        onControlsHeightChange(null);
      };
    }
    const observer = new ResizeObserver(report);
    observer.observe(root);
    return () => {
      observer.disconnect();
      onControlsHeightChange(null);
    };
  }, [onControlsHeightChange]);

  const onCommandTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    if (event.key !== "Enter") {
      return;
    }
    if (!mobileControls && isCommandComposerSubmitShortcut(event)) {
      event.preventDefault();
      if (!disabled) {
        submit();
      }
      return;
    }
    if (enterNewline || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    if (!disabled) {
      submit();
    }
  };

  const mobileModeButton = onToggleMobileMode ? (
    <button
      className="term-key term-key-icon term-mobile-mode-toggle"
      type="button"
      aria-label={mobileModeActive ? "Show Claude Code statusline" : "Hide Claude Code statusline"}
      title={mobileModeActive ? "Show statusline" : "Hide statusline"}
      data-active={mobileModeActive ? "true" : "false"}
      onClick={onToggleMobileMode}
    >
      <Smartphone size={20} />
    </button>
  ) : null;
  const stageButtons = (
    <>
      <button
        className="term-send term-stage-command"
        type="button"
        disabled={disabled || value.length === 0}
        aria-label="Stage command in terminal"
        title="Stage"
        onClick={stage}
      >
        <TextCursorInput size={20} />
      </button>
      {onFollowOnCommand ? (
        <button
          className="term-send term-follow-on-command"
          type="button"
          disabled={disabled}
          aria-label="Send as follow-on reply"
          title={value.length > 0 ? "Follow-on reply (Alt-Enter)" : "Alt-Enter"}
          onClick={followOn}
        >
          <CornerDownRight size={20} />
        </button>
      ) : null}
    </>
  );

  return (
    <div
      ref={rootRef}
      className="terminal-mobile-controls"
      data-expanded={composerOpen || moreKeysOpen ? "true" : "false"}
      data-pinned={pinned ? "true" : "false"}
      data-composing={composerOpen ? "true" : "false"}
    >
      {!compactControls ? (
        <>
      <div className="term-key-strip" aria-label="Common terminal keys">
        <div
          ref={attachQuickKeyScrollHints}
          className="term-key-group"
          role="group"
          aria-label="Terminal quick keys"
        >
          {QUICK_TERMINAL_KEYS.map(({ key, modifiers, label }) => (
            <button key={key.id} className="term-key" type="button" disabled={disabled}
              aria-label={composerOpen ? `Use ${label} key` : undefined}
              aria-pressed={composerOpen ? composerKey?.id === key.id : undefined}
              data-active={composerOpen && composerKey?.id === key.id ? "true" : "false"}
              onPointerDown={preserveTouchInputFocus}
              onClick={() => composerOpen
                ? chooseComposerKey(key, modifiers)
                : onInput(encodeMobileTerminalChord(key, modifiers))}>
              {label}
            </button>
          ))}
          <button className="term-key" type="button" disabled={disabled || composerOpen}
            aria-label="Send Ctrl+Enter" title="Ctrl+Enter"
            onPointerDown={preserveTouchInputFocus}
            onClick={() => onInput(CTRL_ENTER_SEQUENCE)}>
            Ctrl+⏎
          </button>
          {phoneLayout ? (
            <>
              {mobileModeButton}
              {stageButtons}
            </>
          ) : null}
        </div>
        <div className="term-key-actions" role="group" aria-label="Terminal actions">
          <button
            className="term-key term-key-icon"
            type="button"
            aria-label="Upload file"
            title="Upload"
            disabled={uploadDisabled}
            onClick={onUpload}
          >
            <Paperclip size={20} />
          </button>
          <button
            className="term-key term-key-icon"
            type="button"
            aria-label={moreKeysOpen ? "Hide more keys" : "Show more keys"}
            aria-expanded={moreKeysOpen}
            title={moreKeysOpen ? "Hide more keys" : "More keys"}
            onClick={() => {
              if (moreKeysOpen) resetMobileTerminalComposer();
              setMoreKeysOpen((open) => !open);
            }}
          >
            <Keyboard size={20} aria-hidden="true" />
          </button>
          <button
            className="term-key term-key-icon"
            type="button"
            aria-label="Focus terminal keyboard"
            title="Terminal keyboard"
            disabled={disabled}
            onPointerDown={(event) => {
              if (event.pointerType === "touch" || event.pointerType === "pen") {
                event.preventDefault();
                onTerminalFocus();
              }
            }}
            onClick={onTerminalFocus}
          >
            <SquareTerminal size={20} />
          </button>
        </div>
      </div>

      {moreKeysOpen ? (
        <div className="term-key-direct-row" role="group" aria-label="Direct terminal keys">
          {DIRECT_TERMINAL_KEYS.map((key) => renderSharedKey(key, key.id !== "enter"))}
        </div>
      ) : null}

      {moreKeysOpen ? (
        <div className="term-key-more-row" role="group" aria-label="More terminal keys">
          {MORE_TERMINAL_KEYS.map((key) =>
            renderSharedKey(key, key.id !== "home" && key.id !== "end"))}
          <button
            className="term-key term-key-icon term-key-compose-action"
            type="button"
            aria-label={composerOpen ? "Close terminal key composer" : "Compose terminal key"}
            aria-expanded={composerOpen}
            aria-pressed={composerOpen}
            title={composerOpen ? "Close and discard chord" : "Compose key"}
            data-active={composerOpen ? "true" : "false"}
            disabled={disabled && !composerOpen}
            onClick={toggleMobileTerminalComposer}
          >
            <span className="term-key-compose-icon" aria-hidden="true">
              <Keyboard size={15} />
              <Plus className="term-key-compose-plus" size={8} />
            </span>
          </button>
        </div>
      ) : null}

      {composerOpen ? (
        <div className="term-key-composer" aria-label="Terminal key composer">
          <div className="term-key-composer-preview">
            <div className="term-key-composer-preview-label" aria-live="polite">
              <span>Building shortcut</span>
              <strong>{composerChordLabel ?? "Choose a key"}</strong>
            </div>
            <button className="term-key" type="button" aria-label="Cancel shortcut"
              onClick={resetMobileTerminalComposer}>Cancel</button>
            <button
              className="term-key term-key-chord-send"
              type="button"
              aria-label={composerChordLabel ? `Send ${composerChordLabel}` : "Send composed key"}
              title="Send composed key"
              disabled={disabled || !composerKey}
              onClick={sendMobileTerminalChord}
            >
              <Send size={16} aria-hidden="true" /> Send
            </button>
          </div>
          <div className="term-key-composer-modifiers" aria-label="Chord modifiers">
            {MOBILE_TERMINAL_MODIFIERS.map((modifier) => {
              const active = composerModifiers.includes(modifier.id);
              return (
                <button
                  key={modifier.id}
                  className="term-key"
                  type="button"
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  aria-label={`${active ? "Remove" : "Add"} ${modifier.label} modifier`}
                  disabled={disabled}
                  onPointerDown={preserveTouchInputFocus}
                  onClick={() => toggleComposerModifier(modifier.id)}
                >
                  {modifier.label}
                </button>
              );
            })}
          </div>
          <div className="term-key-composer-capture">
            <label>
              <span>Printable key</span>
              <input
                className="mono"
                type="text"
                aria-label="Printable key"
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                inputMode="text"
                spellCheck={false}
                value={printableKey}
                disabled={disabled}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => {
                  const nextPrintableKey = Array.from(event.target.value).at(-1) ?? "";
                  setPrintableKey(nextPrintableKey);
                  setComposerKey(
                    nextPrintableKey ? mobileTerminalPrintableKey(nextPrintableKey) : null,
                  );
                }}
              />
            </label>
          </div>
          <p>Tap a key above or enter a printable key, then Send. Cancel returns to direct keys.</p>
        </div>
      ) : null}
        </>
      ) : null}

      <form
        className="term-input-row"
        data-next-agent-side={nextAgentSide}
        data-expanding={expandingInput ? "true" : "false"}
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled) {
            submit();
          }
        }}
      >
        <div className="term-composer-toolbar" aria-label="Command composer controls">
          <button
            className="term-key term-key-icon term-compact-toggle"
            type="button"
            aria-label={compactControls ? "Show terminal keys" : "Hide terminal keys"}
            title={compactControls ? "Show keys" : "Hide keys"}
            data-active={compactControls ? "false" : "true"}
            onClick={() => onCompactControlsChange(!compactControls)}
          >
            <Keyboard size={20} />
          </button>
          {phoneLayout ? null : mobileModeButton}
          <button
            className="term-key term-key-icon term-pin-cycle"
            type="button"
            aria-label="Next pane (hold to switch between pinned-only and all panes)"
            title={
              paneCycleMode === "pin"
                ? "Next pinned agent (hold to switch mode)"
                : "Next agent (hold to switch mode)"
            }
            data-cycle-mode={paneCycleMode}
            {...paneCyclePress}
          >
            <SkipForward size={20} />
          </button>
          {phoneLayout ? null : stageButtons}
          <button
            className="term-send"
            type="submit"
            disabled={disabled}
            aria-label={value.length > 0 ? "Send command" : "Send enter"}
            title={value.length > 0 ? "Send" : "Enter"}
          >
            <Send size={20} />
          </button>
        </div>
        <div className="term-composer-input">
          <ParlayInput
            key={fieldKey}
            boxId={`herdr-voice-box-${paneId}`}
            value={value}
            onValueChange={setValue}
            onVoiceSubmit={submitVoiceEnder}
            onNextAgent={onNextAgentPane}
            onPrevAgent={onPrevAgentPane}
            disabled={disabled}
            expandingInput={expandingInput}
            enterNewline={enterNewline}
            controlsScalePercent={controlsScalePercent}
            voiceSubmitEnabled={voiceSubmitEnabled}
            onKeyDown={onCommandTextareaKeyDown}
            onCompositionStart={onCommandCompositionStart}
            onCompositionEnd={onCommandCompositionEnd}
            inputRef={setCommandInputNode}
          />
        </div>
      </form>
    </div>
  );
}

type CommandComposerShortcutEvent = Pick<
  KeyboardEvent<HTMLTextAreaElement>,
  "altKey" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;

export function isCommandComposerSubmitShortcut(
  event: CommandComposerShortcutEvent,
  platform = typeof navigator === "undefined" ? "" : navigator.platform,
) {
  if (event.key !== "Enter" || event.altKey || event.shiftKey) {
    return false;
  }
  return platform.startsWith("Mac")
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
}

/** Pi's follow-on key: Alt-Enter (ESC then CR) queues the text as a follow-on rather than steering. */
export const FOLLOW_ON_KEY = "\x1b\r";

// Touch keys act on the focused terminal/input without dismissing its soft keyboard.
// Keep mouse and keyboard activation native, and send/select only through onClick.
function preserveTouchInputFocus(event: ReactPointerEvent<HTMLButtonElement>) {
  if (event.pointerType === "touch" || event.pointerType === "pen") {
    event.preventDefault();
  }
}

const QUICK_TERMINAL_KEYS: {
  key: MobileTerminalChordKey;
  modifiers: MobileTerminalModifier[];
  label: string;
}[] = [
  ...MOBILE_TERMINAL_SPECIAL_KEYS.filter((key) => ["escape", "tab"].includes(key.id))
    .map((key) => ({ key, modifiers: [], label: key.label })),
  ...["1", "2", "3"].map((value) => ({
    key: mobileTerminalPrintableKey(value), modifiers: [], label: value,
  })),
];

function terminalSocketUrl(
  wsUrl: (path: string, query?: URLSearchParams) => string,
  terminalId: string,
  size: TerminalSize,
  coalesceMs: number,
  requestGzipOutput: boolean,
) {
  // Detect device/client type
  const ua = navigator.userAgent.toLowerCase();
  let deviceType = "browser";
  let deviceName = "web";

  if (ua.includes("ipad")) {
    deviceType = "tablet";
    deviceName = "ipad";
  } else if (ua.includes("iphone")) {
    deviceType = "mobile";
    deviceName = "iphone";
  } else if (ua.includes("android")) {
    deviceType = ua.includes("tablet") ? "tablet" : "mobile";
    deviceName = "android";
  } else if (ua.includes("macintosh")) {
    deviceType = "desktop";
    deviceName = "mac";
  } else if (ua.includes("windows")) {
    deviceType = "desktop";
    deviceName = "windows";
  } else if (ua.includes("linux")) {
    deviceType = "desktop";
    deviceName = "linux";
  }

  const params = new URLSearchParams({
    terminal_id: terminalId,
    cols: String(size.cols),
    rows: String(size.rows),
    takeover: "false",
    coalesce_ms: String(coalesceMs),
    device_name: deviceName,
    device_type: deviceType,
    app_id: "herdr-web",
  });
  if (requestGzipOutput) {
    params.set("output_encoding", "gzip");
  }
  return wsUrl("/ws/terminal", params);
}

async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-10000px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    if (!document.execCommand("copy")) {
      throw new Error("execCommand copy failed");
    }
  } finally {
    textarea.remove();
  }
}

function uploadCandidatesFromFileList(files: FileList | null): UploadCandidate[] {
  if (!files) {
    return [];
  }
  return Array.from(files).map((file) => ({
    blob: file,
    name: file.name.trim() || null,
  }));
}

function uploadCandidatesFromClipboard(data: DataTransfer): UploadCandidate[] {
  const files: UploadCandidate[] = [];
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file") {
      continue;
    }
    const file = item.getAsFile();
    if (!file) {
      continue;
    }
    files.push({
      blob: file,
      name: file.name.trim() || null,
    });
  }
  return files;
}

function uploadConflictMessage(conflict: UploadConflictState) {
  return conflict.path
    ? `${conflict.name} already exists at ${conflict.path}.`
    : `${conflict.name} already exists.`;
}
