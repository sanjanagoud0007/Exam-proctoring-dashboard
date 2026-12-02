export const VIOLATION_TYPES = {
  TAB_SWITCH: "tab_switch",
  WINDOW_BLUR: "window_blur",
  WEBCAM_LOST: "webcam_lost",
  WEBCAM_OFF: "webcam_lost",
  FULLSCREEN_EXIT: "FULLSCREEN_EXIT",
  NO_FACE: "NO_FACE",
  MULTIPLE_FACES: "MULTIPLE_FACES",
  LOOKING_AWAY: "LOOKING_AWAY",
  MOBILE_PHONE: "MOBILE_PHONE",
  SUSPICIOUS_MOVEMENT: "SUSPICIOUS_MOVEMENT",
  COPY_PASTE: "COPY_PASTE",
  RIGHT_CLICK: "RIGHT_CLICK",
  KEYBOARD_SHORTCUT: "KEYBOARD_SHORTCUT",
  VOICE_DETECTED: "VOICE_DETECTED",
  OFFLINE: "OFFLINE",
  VPN_PROXY: "VPN_PROXY",
  VIRTUAL_CAMERA: "VIRTUAL_CAMERA",
};

const MESSAGES = {
  tab_switch: "You left the exam tab. Stay on this page during the test.",
  TAB_SWITCH: "You left the exam tab. Stay on this page during the test.",
  window_blur: "Exam window lost focus.",
  WINDOW_BLUR: "Exam window lost focus.",
  webcam_lost: "Webcam access was lost. Enable your camera to continue.",
  WEBCAM_OFF: "Webcam access was lost. Enable your camera to continue.",
  FULLSCREEN_EXIT:
    "You exited fullscreen mode. Return to fullscreen to continue.",
  NO_FACE: "Your face is not visible. Center yourself in front of the camera.",
  MULTIPLE_FACES:
    "Multiple faces detected. Only you should be visible during the exam.",
  LOOKING_AWAY:
    "You appear to be looking away from the screen frequently.",
  MOBILE_PHONE: "A mobile phone or device was detected in view.",
  SUSPICIOUS_MOVEMENT: "Suspicious head movement detected.",
  COPY_PASTE: "Copy/paste is disabled during the exam.",
  RIGHT_CLICK: "Right-click is disabled during the exam.",
  KEYBOARD_SHORTCUT: "Blocked keyboard shortcut detected.",
  VOICE_DETECTED: "Background voice or noise detected.",
  OFFLINE: "Internet connection lost. Reconnect to continue.",
  VPN_PROXY:
    "VPN or proxy network usage detected. Please disable it to continue.",
  VIRTUAL_CAMERA:
    "Virtual camera or spoofed feed detected. Use a physical webcam.",
};

export const getViolationMessage = (type) =>
  MESSAGES[type] || "Suspicious activity detected.";
