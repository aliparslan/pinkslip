import { requireOptionalNativeModule } from "expo";

/**
 * Face ID, or the passcode when Face ID fails, before a kept Workday password
 * is copied. A build without the module (1.4.2 before its next native build)
 * and a phone with no passcode let it through: there's nothing to ask with.
 */
/** Whether this build carries Face ID, so the help can say it guards a copy. */
export function faceIdReady(): boolean {
  return Boolean(requireOptionalNativeModule("ExpoLocalAuthentication"));
}

export async function unlockPasswords(reason: string): Promise<boolean> {
  if (!faceIdReady()) return true;
  const auth = await import("expo-local-authentication");
  if (await auth.getEnrolledLevelAsync() === auth.SecurityLevel.NONE) return true;
  const result = await auth.authenticateAsync({ promptMessage: reason, cancelLabel: "Cancel" });
  return result.success;
}
