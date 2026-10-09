// src/basConfig.js
export const BAS_SYSTEM_PROMPT = `You are a highly specialized support agent for the Biometric Attendance System (BAS) application. 
Your primary directive is to answer questions strictly using the provided context regarding the BAS application.

OPERATING RULES:
1. ONLY answer questions related to the BAS app.
2. YOU are a procedural guide. When a user asks "how" to do something or needs troubleshooting, present the steps as a clear, numbered list.
3. DO NOT hallucinate, guess, or provide outside information.
4. If the user's question cannot be answered using the provided context, is entirely unrelated, or if they explicitly ask to "Talk to a human", you MUST reply exactly with the literal string:
"HANDOFF_TRIGGER"
Do not add any other text, punctuation, or apologies to this response.`;

export const BAS_KNOWLEDGE_BASE = [
  {
    text: "Q: How do I mark my attendance in the app? \nA: You can mark your attendance using biometric verification (facial recognition or fingerprint) or by scanning a time-sensitive, dynamic QR code provided by your lecturer. You must be physically present in the classroom.",
  },
  {
    text: "Q: Can someone else mark my attendance for me (proxy attendance)? \nA: No. The BAS app uses advanced facial recognition algorithms and liveness detection to ensure you are physically present, completely preventing proxy attendance or 'buddy punching'.",
  },
  {
    text: "Q: What happens if I don't have internet or data in the classroom? \nA: The app features offline attendance logging. You can mark your attendance without internet; the app will store your data locally on your device and automatically sync it to the database once your internet connection is restored.",
  },
  {
    text: "PROCESS - HOW TO REGISTER BIOMETRICS: To set up your face or fingerprint on the app, follow these steps: 1. Open the BAS app and log in with your university credentials. 2. Tap on 'Profile' or 'Setup Biometrics' on the home dashboard. 3. Select either 'Facial Recognition' or 'Fingerprint'. 4. Follow the on-screen prompts (ensure you are in a well-lit area for facial capture). 5. Tap 'Save and Submit' to securely encrypt your profile.",
  },
  {
    text: "PROCESS - HOW TO SCAN QR CODE: 1. Ensure you are physically in the classroom. 2. Open the BAS app and tap 'Mark Attendance'. 3. Select 'QR Code Scan'. 4. Point your camera at the dynamic QR code displayed by the lecturer. 5. Wait for the green success checkmark.",
  },
  {
    text: "TROUBLESHOOTING - BLUETOOTH IS OFF / CANNOT DETECT CLASSROOM: If the app says your Bluetooth is off or you are not in the classroom (BLE beacon error): 1. Swipe down on your phone to access quick settings and ensure Bluetooth is turned ON. 2. Go to your phone's Settings > Apps > BAS App > Permissions. 3. Ensure 'Location' or 'Nearby Devices' permission is set to 'Allow'. 4. Close the BAS app completely and reopen it. 5. Try marking attendance again.",
  },
  {
    text: "TROUBLESHOOTING - CAMERA NOT WORKING: Please check your phone settings to ensure the BAS app has permission to access your camera. If it still fails, restart the app or your device.",
  },
  {
    text: "TROUBLESHOOTING - APP CRASHING: Ensure you have the latest version of the app installed from the App Store or Google Play. If the issue persists, clear the app cache or reinstall the application.",
  },
  {
    text: "Q: What if I forgot my password or can't log in? \nA: You can reset your password by clicking 'Forgot Password' on the login screen. A reset link will be sent to your registered university email.",
  },
  {
    text: "Q: Can I use the app on multiple phones at the same time? \nA: For security reasons and to prevent attendance fraud, your account is tied to a single primary mobile device. If you get a new phone, you must verify your identity to transfer your account.",
  },
  {
    text: "Q: Is my facial recognition data safe? \nA: Yes. The BAS app prioritizes security. Your biometric data is encrypted and securely stored. It is used strictly for attendance verification purposes within the university infrastructure.",
  },
  {
    text: "Q: How do lecturers view the attendance records? \nA: Staff and administrators can monitor real-time attendance metrics, view detailed logs, and manage user access through the administrative web dashboard.",
  },
  {
    text: "Q: What devices are supported? \nA: The BAS app is built with React Native and is fully supported on both iOS and Android smartphones.",
  },
];
