import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppKeyboardToolbar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
} from "../../src/components/ui";
import { useVault } from "../../src/context/VaultContext";
import {
  buildSignedCounterReviewPackage,
  decodeStatelessShareFragment,
} from "../../src/engines/statelessShare";
import type { ReviewerVerdict } from "../../src/engines/types";
import { useTheme } from "../../src/theme/ThemeContext";
import { RADII } from "../../src/theme/tokens";

export default function SharedSnapshotScreen() {
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const lang: "en" | "pt" = i18n.language?.startsWith("pt") ? "pt" : "en";
  const { token } = useLocalSearchParams<{ token: string }>();
  const { snapshots } = useVault();

  const decoded = useMemo(() => {
    const raw = String(token || "");
    if (raw.includes("v1=") || raw.includes("j1=")) {
      return decodeStatelessShareFragment(raw);
    }
    const local = snapshots.find((s) => s.token === raw) ?? null;
    return local
      ? { valid: true, pkg: null, snapshot: local, error: undefined }
      : { valid: false, pkg: null, snapshot: null, error: "Snapshot not found locally." };
  }, [token, snapshots]);

  const snapshot = decoded.snapshot;
  const [reviewerName, setReviewerName] = useState("");
  const [verdict, setVerdict] = useState<ReviewerVerdict>("APPROVE");
  const [comment, setComment] = useState("");

  const handleExportSignedReview = async () => {
    if (!snapshot || !reviewerName.trim()) return;
    const reviewPkg = buildSignedCounterReviewPackage({
      snapshot,
      reviewerName,
      verdict,
      comment,
    });
    await Clipboard.setStringAsync(JSON.stringify(reviewPkg, null, 2));
    setComment("");
    Alert.alert(
      "SwanGo",
      lang === "pt"
        ? "Parecer assinado (.swango-review.json) copiado! Cole e envie ao titular por mensagem."
        : "Signed counter-review (.swango-review.json) copied! Send it back to the owner privately."
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: 60,
          gap: 14,
        }}
        bottomOffset={36}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: c.textPrimary }}>
            SwanGo Dossier
          </Text>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
        </View>

        {!snapshot ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: c.rose }}>
              {lang === "pt"
                ? "Link inválido ou não encontrado localmente"
                : "Share link invalid or unavailable offline"}
            </Text>
            <Button title="Close" variant="outline" onPress={() => router.back()} />
          </Card>
        ) : (
          <>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Badge label={snapshot.structure_type} tone="cyan" />
                <Badge
                  label={decoded.valid ? "SHA-256 Verified" : "Tampered"}
                  tone={decoded.valid ? "accent" : "rose"}
                />
              </View>
              <Text style={{ fontSize: 11, color: c.textMuted }} numberOfLines={1}>
                ID: {snapshot.payload_sha256.slice(0, 14)} · {snapshot.privacy_mode}
              </Text>
              <View style={{ backgroundColor: c.bgElevated, padding: 10, borderRadius: RADII.md }}>
                <Text style={{ fontSize: 11, color: c.textSecondary, fontFamily: "monospace" }}>
                  {JSON.stringify(snapshot.frozen_payload, null, 2)}
                </Text>
              </View>
            </Card>

            {snapshot.allow_reviewer_feedback !== false && (
              <Card style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: c.textPrimary }}>
                  {lang === "pt"
                    ? "Assinar e Copiar Parecer Local"
                    : "Sign & Copy Offline Counter-Review"}
                </Text>
                <Input
                  label={lang === "pt" ? "Seu nome" : "Your name"}
                  value={reviewerName}
                  onChangeText={setReviewerName}
                />
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {(["APPROVE", "CAUTION", "REJECT"] as const).map((v) => (
                    <Chip key={v} label={v} selected={verdict === v} onPress={() => setVerdict(v)} />
                  ))}
                </View>
                <Input
                  label={lang === "pt" ? "Comentário" : "Comment"}
                  value={comment}
                  onChangeText={setComment}
                />
                <Button
                  title={lang === "pt" ? "Assinar e Copiar JSON" : "Sign & Copy Review"}
                  disabled={!reviewerName.trim()}
                  onPress={() => void handleExportSignedReview()}
                />
              </Card>
            )}
          </>
        )}
      </KeyboardAwareScrollView>
      <AppKeyboardToolbar />
    </View>
  );
}
