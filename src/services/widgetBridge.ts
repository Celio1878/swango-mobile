import { NativeModules, Platform } from "react-native";
import type { WidgetTelemetrySnapshot } from "../engines/types";

interface SwanGoWidgetBridgeInterface {
  updateSnapshot(snapshotJson: string): void;
}

const NativeBridge = NativeModules.SwanGoWidgetBridge as SwanGoWidgetBridgeInterface | undefined;

export function syncTelemetryToHomeWidget(snapshot: WidgetTelemetrySnapshot): void {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return;
  try {
    NativeBridge?.updateSnapshot(JSON.stringify(snapshot));
  } catch {
    // Non-fatal if native widget bridge is unavailable in Expo Go
  }
}
