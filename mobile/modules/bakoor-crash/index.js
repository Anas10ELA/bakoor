import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere there is never a note.
const native = requireOptionalNativeModule("BakoorCrash");

export const lastCrash = () => { try { return native?.lastCrash() || null; } catch { return null; } };
export const clearCrash = () => { try { native?.clearCrash(); } catch { /* nothing kept */ } };
