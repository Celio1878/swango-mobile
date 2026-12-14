import type { ConfigContext, ExpoConfig } from "expo/config";
import { AndroidConfig, type ConfigPlugin, withGradleProperties } from "expo/config-plugins";
import { version } from "./package.json";

const withCustomGradleJvmArgs: ConfigPlugin = (config) => {
  return withGradleProperties(config, (cfg) => {
    AndroidConfig.BuildProperties.updateAndroidBuildProperty(
      cfg.modResults,
      "org.gradle.jvmargs",
      "-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+HeapDumpOnOutOfMemoryError",
      { removePropWhenValueIsNull: false }
    );
    AndroidConfig.BuildProperties.updateAndroidBuildProperty(
      cfg.modResults,
      "org.gradle.workers.max",
      "4",
      { removePropWhenValueIsNull: false }
    );
    return cfg;
  });
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const isProduction = process.env.EAS_BUILD_PROFILE === "production";
  const isArm64Only =
    isProduction || process.env.SWANGO_ANDROID_ARM64_ONLY === "1";
  const buildArchs = isArm64Only ? ["arm64-v8a"] : ["arm64-v8a", "x86_64"];
  const easProjectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || "ffe1c3a0-db1c-4d73-9d67-d5b407345662";

  const plugins: NonNullable<ExpoConfig["plugins"]> = [
    "expo-router",
    "expo-sqlite",
    "expo-secure-store",
    "expo-localization",
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#05090C",
        dark: {
          backgroundColor: "#05090C",
        },
      },
    ],
    [
      "expo-local-authentication",
      {
        faceIDPermission:
          "SwanGo uses Face ID / Biometrics to protect access to your personal financial vault and balances.",
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission:
          "SwanGo uses your camera to scan verifiable SwanGo share QR codes and capture financial receipts or brokerage notes.",
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "SwanGo uses your photo library to attach financial receipts or brokerage statements to your local vault.",
      },
    ],
    [
      "expo-notifications",
      {
        icon: "./assets/android-icon-monochrome.png",
        color: "#10B981",
        defaultChannel: "bills",
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          newArchEnabled: true,
          buildArchs,
          ndkVersion: "27.1.12297006",
          enableProguardInReleaseBuilds: isProduction,
          enableShrinkResourcesInReleaseBuilds: isProduction,
        },
        ios: {
          newArchEnabled: true,
        },
      },
    ],
    [
      "llama.rn",
      {
        enableEntitlements: process.env.SWANGO_IOS_LARGE_MEMORY === "1",
      },
    ],
    "./plugins/withSwanGoWidget.js",
  ];

  return withCustomGradleJvmArgs({
    ...config,
    name: "SwanGo",
    slug: "swango",
    owner: "aldeon-org",
    version,
    runtimeVersion: {
      policy: "appVersion",
    },
    orientation: "portrait",
    icon: "./assets/icon.png",
    scheme: "swango",
    userInterfaceStyle: "automatic",
    platforms: ["android", "ios"],
    ios: {
      bundleIdentifier: "com.aldeon.swango",
      supportsTablet: true,
      icon: "./assets/icon.png",
      associatedDomains: [
        "applinks:swango.aldeon.app",
        "applinks:aldeon.app",
      ],
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyCollectedDataTypes: [],
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1"],
          },
        ],
      },
      entitlements: {
        "aps-environment": isProduction ? "production" : "development",
        "com.apple.security.application-groups": ["group.com.aldeon.swango"],
      },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSFaceIDUsageDescription:
          "SwanGo uses Face ID to protect access to your personal financial vault and balances.",
        NSCameraUsageDescription:
          "SwanGo uses your camera to scan verifiable share QR codes and capture financial receipts.",
        NSPhotoLibraryUsageDescription:
          "SwanGo accesses your photo library to attach financial receipts or brokerage notes.",
        CFBundleAllowMixedLocalizations: true,
        CFBundleLocalizations: ["en", "pt-BR"],
      },
    },
    android: {
      package: "com.aldeon.swango",
      icon: "./assets/icon.png",
      softwareKeyboardLayoutMode: "pan",
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        monochromeImage: "./assets/android-icon-monochrome.png",
        backgroundColor: "#05090C",
      },
      permissions: [
        "android.permission.CAMERA",
        "android.permission.USE_BIOMETRIC",
        "android.permission.USE_FINGERPRINT",
        "android.permission.POST_NOTIFICATIONS",
      ],
      blockedPermissions: ["android.permission.RECORD_AUDIO"],
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: [
            {
              scheme: "https",
              host: "swango.aldeon.app",
              pathPrefix: "/share",
            },
            {
              scheme: "https",
              host: "aldeon.app",
              pathPrefix: "/swango/share",
            },
          ],
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
    },
    web: {
      favicon: "./assets/favicon.png",
    },
    extra: {
      ...config.extra,
      EXPO_PUBLIC_SWANGO_WEB_URL:
        process.env.EXPO_PUBLIC_SWANGO_WEB_URL ?? "https://aldeon.app",
      eas: {
        projectId: easProjectId,
      },
    },
    updates: {
      enabled: true,
      url: `https://u.expo.dev/${easProjectId}`,
    },
    plugins,
    experiments: {
      typedRoutes: true,
    },
  });
};
