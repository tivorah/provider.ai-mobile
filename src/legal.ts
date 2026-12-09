import { Linking } from "react-native";

/** The privacy policy and terms live on the website; the app opens them in the browser. */
const WEB = "https://app.vivaworkbench.com";
export const openPrivacyPolicy = () => { void Linking.openURL(`${WEB}/#/privacy`); };
export const openTerms = () => { void Linking.openURL(`${WEB}/#/terms`); };
