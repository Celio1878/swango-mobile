import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card } from "../../src/components/ui";
import { parseScannedQrOrBarcode } from "../../src/engines/parsers";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function QrScannerModal() {
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";

  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  const handleBarcode = ({ data }: { data: string }) => {
    if (scanned || !data) return;
    setScanned(true);
    const parsed = parseScannedQrOrBarcode(data);

    if (parsed.kind === "swango_share" && parsed.shareToken) {
      router.replace({ pathname: "/share/[token]", params: { token: parsed.shareToken } });
      return;
    }

    if (parsed.kind === "pix_emv" || parsed.kind === "boleto") {
      router.replace({
        pathname: "/modals/quick-log",
        params: {
          amount: parsed.amountBrl ? String(parsed.amountBrl) : "",
          description: parsed.merchantName || (parsed.kind === "boleto" ? "Boleto" : "PIX QR"),
        },
      });
      return;
    }

    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas, paddingTop: insets.top + 12, paddingHorizontal: 16, gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: 18, fontWeight: "800", color: c.textPrimary }}>
          {lang === "pt" ? "Leitor QR PIX / Boleto / Share" : "Scan PIX / Boleto / Share QR"}
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={c.textSecondary} />
        </Pressable>
      </View>

      {!permission?.granted ? (
        <Card style={{ gap: 12 }}>
          <Text style={{ fontSize: 13, color: c.textSecondary }}>
            {lang === "pt"
              ? "Permita acesso à câmera para escanear códigos PIX, boletos ou links compartilhados SwanGo."
              : "Grant camera permission to scan PIX EMV QR codes, boletos, or SwanGo share links."}
          </Text>
          <Button
            title={lang === "pt" ? "Autorizar Câmera" : "Allow Camera"}
            onPress={() => void requestPermission()}
          />
        </Card>
      ) : (
        <View style={{ flex: 1, borderRadius: RADII.xl, overflow: "hidden", marginBottom: insets.bottom + 20 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr", "ean13", "itf14", "code128"] }}
            onBarcodeScanned={handleBarcode}
          />
          {scanned && (
            <View style={{ position: "absolute", bottom: 24, left: 24, right: 24 }}>
              <Button title={lang === "pt" ? "Escanear novamente" : "Scan again"} onPress={() => setScanned(false)} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}
