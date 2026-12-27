export interface PatientStrings {
  language: {
    label: string;
    chooseTitle: string;
    continue: string;
    english: string;
    hindi: string;
    marathi: string;
    beta: string;
    searchPlaceholder: string;
    noLanguageResults: string;
    textOnly: string;
  };
  layout: {
    skipToMain: string;
    emergency: string;
    safety: string;
    changeLanguage: string;
    languageAria: string;
    forDoctors: string;
  };
  common: {
    back: string;
    continue: string;
    optional: string;
    notStated: string;
    notSure: string;
    yes: string;
    no: string;
    none: string;
    patientReported: string;
    loading: string;
    errorTitle: string;
    step: string;
  };
  wizard: {
    helpingSomeone: string;
    consentTitle: string;
    consentText: string;
    consentAgree: string;
    recordingConsent: string;
    recordingConsentNote: string;
    speakTitle: string;
    intakeModeTitle: string;
    intakeModeDescription: string;
    modeSpeak: string;
    modeSpeakDescription: string;
    modeType: string;
    modeTypeDescription: string;
    modePictures: string;
    modePicturesDescription: string;
    pictureInstructions: string;
    symptomChoices: string;
    bodyMap: string;
    bodyMapFront: string;
    bodyMapBack: string;
    bodyAreas: Record<string, string>;
    painScale: string;
    painNone: string;
    painWorst: string;
    spokenGuidance: string;
    signLanguageComingSoon: string;
    typeInstead: string;
    typeWords: string;
    waitForRecording: string;
    autosaved: string;
    detailsTitle: string;
    continueDetails: string;
    preferredName: string;
    age: string;
    agePlaceholder: string;
    ageGroups: Record<string, string>;
    sex: string;
    sexOptions: Record<string, string>;
    weight: string;
    weightUnit: string;
    dontKnowWeight: string;
    height: string;
    heightUnit: string;
    dontKnowHeight: string;
    doctorMayCall: string;
    callbackPhone: string;
    phonePlaceholder: string;
    allergies: string;
    allergiesOptions: Record<string, string>;
    allergyDetails: string;
    medicines: string;
    medicinesOptions: Record<string, string>;
    medicineDetails: string;
    readings: string;
    readingsNote: string;
    readingWhen: Record<string, string>;
    temperatureUnit: string;
    temperature: string;
    systolic: string;
    diastolic: string;
    pressureUnit: string;
    review: string;
    reviewTitle: string;
    words: string;
    editedWords: string;
    translationLoading: string;
    translationLabel: string;
    translationNote: string;
    translationUnavailable: string;
    factSummary: string;
    symptomFactLabel: string;
    durationFactLabel: string;
    negationFactLabel: string;
    medicinesFactLabel: string;
    allergiesFactLabel: string;
    factSource: string;
    confirmFacts: string;
    factsConfirmed: string;
    factExtractionUnavailable: string;
    numberChangedWarning: string;
    negationChangedWarning: string;
    translationLoadingPatient: string;
    basicDetails: string;
    name: string;
    ageLabel: string;
    sexLabel: string;
    weightLabel: string;
    heightLabel: string;
    callback: string;
    callbackNotAllowed: string;
    allergiesLabel: string;
    medicinesLabel: string;
    readingsLabel: string;
    readBack: string;
    listenConfirmed: string;
    sendWithoutListening: string;
    editWords: string;
    recordingWillUpload: string;
    sendWithoutAudio: string;
    send: string;
    sending: string;
    doneTitle: string;
    doneText: string;
    accessCode: string;
    printCode: string;
    checkReply: string;
    errorAutosave: string;
    errorDetails: string;
    errorStart: string;
    errorConsent: string;
    errorContinue: string;
    errorWords: string;
    errorSend: string;
    chooseTemperatureUnit: string;
  };
  dashboard: {
    title: string;
    emergencyExplanation: string;
    yourReply: string;
    aiTranslation: string;
    newReply: string;
    listenReply: string;
    originalReply: string;
    languageNotStated: string;
    adviceLevels: Record<string, string>;
    playVoice: string;
    pauseVoice: string;
    playbackSpeed: string;
    slow: string;
    normal: string;
    openPdf: string;
    openImage: string;
    followup: string;
    replyNotice: string;
    fullReply: string;
    noLogin: string;
    headline: string;
    intro: string;
    describeProblem: string;
    accessCode: string;
    saveCode: string;
    copy: string;
    copied: string;
    codeAfterStart: string;
    checkDoctorReply: string;
    lastSubmission: string;
    status: Record<string, string>;
    doctorQuestion: string;
    openTracker: string;
    noConsultation: string;
    emptyDescription: string;
    enterCode: string;
    switchRole: string;
    translationUnavailable: string;
    translationLoading: string;
    statusErrorTitle: string;
    statusError: string;
    replyErrorTitle: string;
    replyError: string;
    retry: string;
    copyError: string;
  };
  nav: {
    dashboard: string;
    voiceCheck: string;
    translationCheck: string;
    profile: string;
  };
  profile: {
    title: string;
    description: string;
    patientName: string;
    loadErrorTitle: string;
    loadError: string;
    saveErrorTitle: string;
    saveError: string;
    savedDescription: string;
    details: string;
    fullName: string;
    email: string;
    emailHint: string;
    dateOfBirth: string;
    dateHint: string;
    preferredLanguage: string;
    languageDescription: string;
    languageAvailable: string;
    unsavedChanges: string;
    saved: string;
    save: string;
  };
  track: {
    title: string;
    description: string;
    accessCode: string;
    codePlaceholder: string;
    checkStatus: string;
    codeNotFound: string;
    statusError: string;
    originalAttachmentNotice: string;
    sent: string;
    seen: string;
    replyReady: string;
    newReply: string;
    doctorQuestion: string;
    yourAnswer: string;
    answerPlaceholder: string;
    listenQuestion: string;
    send: string;
    yourLanguage: string;
    translationFallback: string;
    translationLoading: string;
    answerError: string;
    originalWords: string;
    sourceLanguageUnknown: string;
    noTextReply: string;
    followup: string;
    listenReply: string;
    doctorVoice: string;
    playVoice: string;
    pauseVoice: string;
    playbackSpeed: string;
    slow: string;
    normal: string;
    loadingVoice: string;
    prescriptionImages: string;
    openPdf: string;
    viewImage: string;
    replyNotice: string;
    fileError: string;
    refreshError: string;
    waitingReply: string;
    newProblem: string;
    imageTitle: string;
    zoomOut: string;
    zoomIn: string;
    download: string;
    print: string;
    pdfTitle: string;
    imageAlt: string;
  };
  audio: {
    recorder: string;
    encouragement: string;
    start: string;
    pause: string;
    finish: string;
    resume: string;
    processing: string;
    parts: string;
    part: string;
    retryPart: string;
    failedPart: string;
    waiting: string;
    transcribing: string;
    messageTranscript: string;
    yourWords: string;
    transcriptPlaceholder: string;
    transcriptEditable: string;
    typeInstead: string;
    transcriptNotice: string;
    dictation: string;
    finishDictation: string;
    permissionDenied: string;
    microphoneUnavailable: string;
    microphoneDisconnected: string;
    unsupportedBrowser: string;
    sessionLimit: string;
    voiceNotConfigured: string;
  };
  listen: {
    playbackSpeed: string;
    slow: string;
    normal: string;
    stop: string;
    listen: string;
    loading: string;
    playing: string;
    loadingAudio: string;
    stopAudio: string;
    aiVoice: string;
    deviceVoice: string;
    audioUnavailable: string;
    audioError: string;
  };
}

export const patientEn: PatientStrings = {
  nav: {
    dashboard: "Dashboard",
    voiceCheck: "Voice check",
    translationCheck: "Translation check",
    profile: "Profile",
  },
  profile: {
    title: "Your profile",
    description: "Manage your name, optional date of birth, and preferred consultation language.",
    patientName: "Patient",
    loadErrorTitle: "Could not load profile",
    loadError: "We could not load your profile or language list. Check your connection and try again.",
    saveErrorTitle: "Could not save profile",
    saveError: "We could not save your changes. Check your connection and try again.",
    savedDescription: "Your preferred language and details have been updated.",
    details: "Personal details",
    fullName: "Full name",
    email: "Email address",
    emailHint: "Email cannot be changed here.",
    dateOfBirth: "Date of birth",
    dateHint: "Optional. Helps your doctor. You can leave this blank.",
    preferredLanguage: "Preferred language",
    languageDescription: "This selects the language used for your consultation and replies. Some translations are beta.",
    languageAvailable: "Available for selection",
    unsavedChanges: "You have unsaved changes.",
    saved: "All changes saved.",
    save: "Save profile",
  },
  language: {
    label: "Language",
    chooseTitle: "Choose your language",
    continue: "Continue",
    english: "English",
    hindi: "Hindi",
    marathi: "Marathi",
    beta: "Beta",
    searchPlaceholder: "Search by language name…",
    noLanguageResults: "No matching language found.",
    textOnly: "Read-aloud is not available for this language. The reply is available as text.",
  },
  layout: {
    skipToMain: "Skip to main content",
    emergency: "Emergency? Call 112 now.",
    safety: "Describe in your language. A doctor reviews and advises. AI only translates.",
    changeLanguage: "Change language",
    languageAria: "Choose your language",
    forDoctors: "For doctors",
  },
  common: {
    back: "Back",
    continue: "Continue",
    optional: "optional",
    notStated: "Not stated",
    notSure: "Not sure",
    yes: "Yes",
    no: "No",
    none: "None",
    patientReported: "Patient-reported, not verified",
    loading: "Loading…",
    errorTitle: "Something went wrong",
    step: "Step {step} of {total}",
  },
  wizard: {
    helpingSomeone: "I am helping someone",
    consentTitle: "Before you begin",
    consentText: "We collect your original words and only the optional basic details you choose to share, including an optional callback phone only if you allow a doctor to call. The doctor handling your case can review them. Transcription audio segments are not kept. Your full recording is stored only if you turn on the separate listen option; it and your consultation are deleted after 72 hours. AI transcription or translation may make mistakes, and your original words stay available to the doctor. AI does not diagnose or prescribe. Medical advice comes only from the doctor. You can skip optional questions or stop at any time.",
    consentAgree: "I understand and agree to share this information with a doctor.",
    recordingConsent: "Let the doctor listen to my recording (deleted after 72 hours).",
    recordingConsentNote: "Optional. Off unless you choose it.",
    speakTitle: "Tell us in your own words",
    intakeModeTitle: "How would you like to tell us?",
    intakeModeDescription: "Choose the way that works best for you. You can change this choice at any time.",
    modeSpeak: "Speak",
    modeSpeakDescription: "Tell us about the problem using your voice.",
    modeType: "Type",
    modeTypeDescription: "Write what you are experiencing.",
    modePictures: "Pictures",
    modePicturesDescription: "Choose pictures and simple options instead of speaking or typing.",
    pictureInstructions: "These choices describe what you are experiencing; they are not a diagnosis.",
    symptomChoices: "Choose any symptoms you have",
    bodyMap: "Where does it hurt or feel different?",
    bodyMapFront: "Front of body",
    bodyMapBack: "Back of body",
    bodyAreas: { head: "Head & Neck", chest: "Chest", stomach: "Stomach / Abdomen", left_arm: "Left Arm", right_arm: "Right Arm", legs: "Legs & Knees", upper_back: "Upper Back & Shoulders", lower_back: "Lower Back" },
    painScale: "How much pain are you feeling?",
    painNone: "No pain",
    painWorst: "Worst pain",
    spokenGuidance: "Hear spoken guidance",
    signLanguageComingSoon: "Sign language: coming soon",
    typeInstead: "Type your words instead",
    typeWords: "Type your words instead",
    waitForRecording: "Finish the recording and wait for processing before continuing.",
    autosaved: "Your draft is saved automatically.",
    detailsTitle: "A few basic details",
    continueDetails: "Continue to basic details",
    preferredName: "Preferred name (optional)",
    age: "Age (optional)",
    agePlaceholder: "Enter age or choose an age group",
    ageGroups: {
      child_0_12: "0–12 years",
      teen_13_17: "13–17 years",
      adult_18_44: "18–44 years",
      middle_45_64: "45–64 years",
      senior_65_plus: "65+ years",
      prefer_not_to_say: "Prefer not to say",
    },
    sex: "Sex (optional)",
    sexOptions: { female: "Female", male: "Male", other: "Other", prefer_not_to_say: "Prefer not to say" },
    weight: "Weight in kg (optional)",
    weightUnit: "kg",
    dontKnowWeight: "I do not know my weight",
    height: "Height in cm (optional)",
    heightUnit: "cm",
    dontKnowHeight: "I do not know my height",
    doctorMayCall: "Doctor may call me",
    callbackPhone: "Callback phone (optional)",
    phonePlaceholder: "10-digit Indian mobile number",
    allergies: "Allergies (optional)",
    allergiesOptions: { none: "None known", yes: "Yes", not_sure: "Not sure" },
    allergyDetails: "What should the doctor know? (optional)",
    medicines: "Current medicines (optional)",
    medicinesOptions: { none: "Not taking any", taking: "Taking medicines", not_sure: "Not sure" },
    medicineDetails: "What are you taking? (optional)",
    readings: "Optional readings you have already measured",
    readingsNote: "We show the values and units only; no interpretation is provided.",
    readingWhen: { today: "Today", yesterday: "Yesterday", earlier: "Earlier", not_measured: "Do not know / did not measure" },
    temperatureUnit: "Temperature unit (optional)",
    temperature: "Temperature value (optional)",
    systolic: "Blood pressure — top (systolic mmHg, optional)",
    diastolic: "Blood pressure — bottom (diastolic mmHg, optional)",
    pressureUnit: "mmHg",
    review: "Review",
    reviewTitle: "Review before sending",
    words: "Your words",
    editedWords: "Your edited version:",
    translationLoading: "Preparing an English translation…",
    translationLabel: "AI-generated translation",
    translationNote: "May contain errors; your original words are kept above.",
    translationUnavailable: "English translation is not available. Your original words will still be sent.",
    factSummary: "Facts stated in your words",
    symptomFactLabel: "Symptoms",
    durationFactLabel: "Duration",
    negationFactLabel: "No / not",
    medicinesFactLabel: "Medicines",
    allergiesFactLabel: "Allergies",
    factSource: "From your original words",
    confirmFacts: "I confirm these facts and my original words",
    factsConfirmed: "You confirmed these facts.",
    factExtractionUnavailable: "Fact summary is unavailable. You can still review and send your original words.",
    numberChangedWarning: "Check this translation: a number may have changed.",
    negationChangedWarning: "Check this translation: a word such as no/not may have changed.",
    translationLoadingPatient: "Preparing a translation…",
    basicDetails: "Basic details",
    name: "Name",
    ageLabel: "Age",
    sexLabel: "Sex",
    weightLabel: "Weight",
    heightLabel: "Height",
    callback: "Callback",
    callbackNotAllowed: "Patient did not allow a call",
    allergiesLabel: "Allergies",
    medicinesLabel: "Current medicines",
    readingsLabel: "Readings",
    readBack: "Listen to the read-back",
    listenConfirmed: "I listened to the read-back",
    sendWithoutListening: "Send without listening",
    editWords: "Something is wrong — go back to edit",
    recordingWillUpload: "Your recording will be uploaded only because you chose to let the doctor listen. It is deleted after 72 hours.",
    sendWithoutAudio: "If the recording upload fails, send my words without the audio",
    send: "Send to doctor",
    sending: "Sending…",
    doneTitle: "Your words have been sent",
    doneText: "Keep this access code to check your doctor’s reply.",
    accessCode: "Access code",
    printCode: "Print this code",
    checkReply: "Check doctor’s reply",
    errorAutosave: "Your words could not be autosaved. Please check your connection.",
    errorDetails: "Your details could not be autosaved. Please check your connection.",
    errorStart: "Could not start your consultation.",
    errorConsent: "Could not save your consent.",
    errorContinue: "Finish your recording and wait for its parts to process before continuing.",
    errorWords: "Could not save your words.",
    errorSend: "Could not send your consultation.",
    chooseTemperatureUnit: "Choose °C or °F for the temperature, or clear the value.",
  },
  dashboard: {
    title: "Patient home",
    emergencyExplanation: "Describe in your language. A doctor reviews and advises. AI only translates.",
    yourReply: "Advice and prescription from your doctor",
    aiTranslation: "AI translation",
    newReply: "New reply",
    listenReply: "Listen to doctor’s reply",
    originalReply: "Doctor’s original",
    languageNotStated: "Language not stated",
    adviceLevels: { come_now: "Come in today", within_2_3_days: "Visit within 2–3 days", visit_within_2_3_days: "Visit within 2–3 days", routine: "Routine follow-up", emergency_go_now: "Go to emergency / hospital now", not_selected: "Not stated" },
    playVoice: "Play doctor’s voice",
    pauseVoice: "Pause doctor’s voice",
    playbackSpeed: "Playback speed",
    slow: "Slow",
    normal: "Normal",
    openPdf: "Open prescription PDF",
    openImage: "Open prescription image",
    followup: "Follow-up",
    replyNotice: "Advice and prescription come from your doctor.",
    fullReply: "Open full reply, view images, and print",
    noLogin: "No login required",
    headline: "How can we help today?",
    intro: "Speak in your own language or tap where it hurts. Your doctor will review it and reply here.",
    describeProblem: "Describe your problem",
    accessCode: "Your access code",
    saveCode: "Save this 8-character code to check your doctor’s reply on any phone.",
    copy: "Copy",
    copied: "Copied",
    codeAfterStart: "Your 8-character code will appear here once you start describing your problem.",
    checkDoctorReply: "Check doctor’s reply",
    lastSubmission: "Last submission",
    status: { draft: "Draft", submitted: "Sent — awaiting doctor", reviewed: "Seen by doctor", replied: "Doctor replied" },
    doctorQuestion: "The doctor asked you a question",
    openTracker: "Open reply tracker",
    noConsultation: "No consultation sent yet",
    emptyDescription: "Tap Describe your problem above, or enter an existing code.",
    enterCode: "Enter an access code",
    switchRole: "Switch role",
    translationUnavailable: "Translation is not available. The doctor’s original message is shown below.",
    translationLoading: "Preparing a translation…",
    statusErrorTitle: "Could not load your consultation",
    statusError: "The server may be waking up or your connection may be interrupted. Try again.",
    replyErrorTitle: "Could not load the doctor's reply",
    replyError: "The reply could not be loaded. Check your connection and try again.",
    retry: "Try again",
    copyError: "The access code could not be copied. Please write it down.",
  },
  track: {
    title: "Check your doctor’s reply",
    description: "Enter your 8-character code (for example ABCD-EFGH) to view your consultation status. This page refreshes automatically every 15 seconds.",
    accessCode: "Access code",
    codePlaceholder: "XXXX-XXXX",
    checkStatus: "Check status",
    codeNotFound: "Code not found or expired",
    statusError: "Your reply status could not be loaded. The server may be waking up; try again.",
    originalAttachmentNotice: "Original prescription attachment. It is not read or translated.",
    sent: "Sent",
    seen: "Seen by a doctor",
    replyReady: "Reply ready",
    newReply: "New doctor reply",
    doctorQuestion: "The doctor asked you a question",
    yourAnswer: "Your answer",
    answerPlaceholder: "Type or dictate your reply…",
    listenQuestion: "Listen to question",
    send: "Send",
    yourLanguage: "Text in your language",
    translationFallback: "Translation is not available. The doctor’s original message is shown below.",
    translationLoading: "Preparing a translation…",
    answerError: "Your answer could not be sent. Please try again.",
    originalWords: "Doctor’s original words",
    sourceLanguageUnknown: "Language not stated",
    noTextReply: "No text message was attached.",
    followup: "Follow-up",
    listenReply: "Listen to doctor’s reply",
    doctorVoice: "Doctor voice message",
    playVoice: "Play doctor’s voice",
    pauseVoice: "Pause doctor’s voice",
    playbackSpeed: "Playback speed",
    slow: "Slow",
    normal: "Normal",
    loadingVoice: "Loading the voice message…",
    prescriptionImages: "Prescription image(s)",
    openPdf: "Open prescription PDF",
    viewImage: "View prescription image",
    replyNotice: "Advice and prescription come from your doctor.",
    fileError: "This reply file could not be opened.",
    refreshError: "Reply details could not be refreshed.",
    waitingReply: "A doctor has not replied yet. Check back soon—your code stays valid for 72 hours.",
    newProblem: "Need to describe a new problem? Start here",
    imageTitle: "Prescription image",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    download: "Download",
    print: "Print",
    pdfTitle: "Prescription PDF",
    imageAlt: "Doctor’s prescription image",
  },
  audio: {
    recorder: "Long voice recorder",
    encouragement: "Take your time. Keep talking. You can pause.",
    start: "Start speaking",
    pause: "Pause",
    finish: "Finish",
    resume: "Resume",
    processing: "Processing {count} parts…",
    parts: "Transcription parts",
    part: "Part {number}",
    retryPart: "Retry part {number}",
    failedPart: "Could not transcribe this part, tap to retry.",
    waiting: "Waiting to transcribe…",
    transcribing: "Transcribing this part…",
    messageTranscript: "Message transcript",
    yourWords: "Your words (editable after transcription)",
    transcriptPlaceholder: "Your words will appear here as parts are transcribed.",
    transcriptEditable: "The combined transcript becomes editable after all parts finish successfully. Your original words remain preserved.",
    typeInstead: "Type instead",
    transcriptNotice: "AI-generated transcription. Please check that it matches your words.",
    dictation: "Dictate",
    finishDictation: "Finish dictation",
    permissionDenied: "Microphone permission was denied. Allow microphone access or type instead.",
    microphoneUnavailable: "The microphone is unavailable. Check your device or type instead.",
    microphoneDisconnected: "Microphone disconnected. Your completed parts are still saved.",
    unsupportedBrowser: "Voice recording is not supported in this browser. Please type instead.",
    sessionLimit: "This session reached its recording time limit. Send what you have or continue by typing.",
    voiceNotConfigured: "Voice typing is not set up. Please type instead.",
  },
  listen: {
    playbackSpeed: "Playback speed",
    slow: "Slow",
    normal: "Normal",
    stop: "Stop",
    listen: "Listen",
    loading: "Loading…",
    playing: "Playing",
    loadingAudio: "Loading audio",
    stopAudio: "Stop audio",
    aiVoice: "AI voice",
    deviceVoice: "Device voice",
    audioUnavailable: "Audio is not available for this language yet.",
    audioError: "Could not load audio.",
  },
};