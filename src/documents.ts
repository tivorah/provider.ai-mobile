import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ApiError, currentWorkspace, documentsApi, type DocumentArea, type DocumentKind, type DocumentReadState, type DocumentReviewState } from "./api";
import type { Tone } from "./components/Badge";

export const kindLabels: Record<DocumentKind, string> = { policy: "Policy", procedure: "Procedure", form: "Form", guide: "Guide", plan: "Plan", other: "Other" };
/** Areas follow the NDIS Practice Standards, as on the web. */
export const areaLabels: Record<DocumentArea, string> = {
  governance: "Governance and operations", rights: "Rights and responsibilities", supports: "Provision of supports", environment: "Support environment",
  workforce: "Workforce", incidents: "Incidents and complaints", risk: "Risk and emergencies", clinical: "High-intensity and clinical", privacy: "Information and privacy", other: "Other",
};
export const readMeta: Record<DocumentReadState, { label: string; tone: Tone }> = {
  overdue: { label: "Overdue", tone: "danger" }, to_read: { label: "To read", tone: "warning" }, acknowledged: { label: "Read", tone: "success" }, not_needed: { label: "For reference", tone: "neutral" },
};
export const reviewMeta: Record<DocumentReviewState, { label: string; tone: Tone }> = {
  overdue: { label: "Review overdue", tone: "danger" }, due_soon: { label: "Review due soon", tone: "warning" }, ok: { label: "Reviewed", tone: "neutral" }, not_set: { label: "No review date", tone: "neutral" },
};

const typeFor = (name: string) => {
  const extension = name.split(".").pop()?.toLowerCase();
  return extension === "pdf" ? { mimeType: "application/pdf", UTI: "com.adobe.pdf" }
    : extension === "docx" ? { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", UTI: "org.openxmlformats.wordprocessingml.document" }
    : extension === "doc" ? { mimeType: "application/msword", UTI: "com.microsoft.word.doc" }
    : extension === "png" ? { mimeType: "image/png", UTI: "public.png" }
    : extension === "jpg" || extension === "jpeg" ? { mimeType: "image/jpeg", UTI: "public.jpeg" }
    : { mimeType: "application/octet-stream", UTI: "public.data" };
};

/**
 * Downloads the version in use to the phone and hands it to the phone's viewer (Quick Look on iPhone, an app that
 * opens it on Android). The server records the open, which is what lets the person confirm they've read it.
 */
export async function openDocument(token: string, documentId: string, versionId: string, fileName: string) {
  const safe = fileName.replace(/[^A-Za-z0-9._ -]/g, "_").slice(-120) || "document";
  const target = new File(Paths.cache, `policies-${versionId.slice(0, 8)}-${safe}`);
  const workspace = currentWorkspace();
  try {
    await File.downloadFileAsync(documentsApi.fileUrl(documentId, versionId), target, { idempotent: true, headers: { authorization: `Bearer ${token}`, ...(workspace ? { "x-provider-workspace": workspace } : {}) } });
  } catch {
    throw new ApiError("The document couldn't be downloaded. Check your connection and try again.", 0, "DOWNLOAD_FAILED");
  }
  if (!(await Sharing.isAvailableAsync())) throw new ApiError("This phone can't open documents from the app.", 0, "NO_VIEWER");
  await Sharing.shareAsync(target.uri, { ...typeFor(safe), dialogTitle: fileName });
}
