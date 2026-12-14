/**
 * CommonJS Expo CNG plugin configuring native Android & iOS Home Screen Telemetry Widgets
 * for SwanGo Mobile (com.aldeon.swango).
 *
 * Authored in CommonJS .js (+ .d.ts) so @expo/config Sucrase loads it without TS import errors.
 */
const fs = require("fs");
const path = require("path");
const {
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withMainApplication,
} = require("expo/config-plugins");

const WIDGET_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/swango_widget_bg"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_brand"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="SWANGO TELEMETRY"
            android:textColor="#10B981"
            android:textSize="11sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_status_pill"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/swango_widget_pill"
            android:paddingLeft="8dp"
            android:paddingTop="3dp"
            android:paddingRight="8dp"
            android:paddingBottom="3dp"
            android:text="GREEN"
            android:textColor="#F8FAFC"
            android:textSize="10sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_cash_label"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:text="Free Cash"
        android:textColor="#94A3B8"
        android:textSize="11sp" />

    <TextView
        android:id="@+id/widget_free_cash"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="R$ 0,00"
        android:textColor="#F8FAFC"
        android:textSize="22sp"
        android:textStyle="bold" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_surplus"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="Surplus: R$ 0,00"
            android:textColor="#06B6D4"
            android:textSize="11sp" />

        <TextView
            android:id="@+id/widget_next_bill"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="No bills due"
            android:textColor="#F59E0B"
            android:textSize="11sp" />
    </LinearLayout>
</LinearLayout>
`;

const WIDGET_BG_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#0B1218" />
    <stroke android:width="1dp" android:color="#1D2C38" />
    <corners android:radius="18dp" />
</shape>
`;

const WIDGET_PILL_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#153E31" />
    <corners android:radius="10dp" />
</shape>
`;

const WIDGET_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/widget_swango_telemetry"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
`;

const WIDGET_PROVIDER_KT = `package com.aldeon.swango.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.aldeon.swango.R
import org.json.JSONObject

class SwanGoTelemetryWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SNAPSHOT, null)
        val json = try {
            if (raw != null) JSONObject(raw) else JSONObject()
        } catch (_: Exception) {
            JSONObject()
        }

        val veiled = json.optBoolean("privacyVeiled", false)
        val freeCash = if (veiled) "R$ •••••" else json.optString("freeCashFormatted", "R$ 0,00")
        val surplus = if (veiled) "Surplus: R$ •••••" else json.optString("surplusFormatted", "Surplus: R$ 0,00")
        val status = json.optString("trafficLight", "GREEN")
        val nextBill = json.optString("nextBillSummary", "No bills due")

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_swango_telemetry)
            views.setTextViewText(R.id.widget_free_cash, freeCash)
            views.setTextViewText(R.id.widget_surplus, surplus)
            views.setTextViewText(R.id.widget_status_pill, status)
            views.setTextViewText(R.id.widget_next_bill, nextBill)

            val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
            if (launchIntent != null) {
                launchIntent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                val pending = PendingIntent.getActivity(
                    context,
                    0,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_root, pending)
            }
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    companion object {
        const val PREFS_NAME = "swango_widget_prefs"
        const val KEY_SNAPSHOT = "telemetry_snapshot_json"
    }
}
`;

const WIDGET_BRIDGE_MODULE_KT = `package com.aldeon.swango.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SwanGoWidgetBridgeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "SwanGoWidgetBridge"

    @ReactMethod
    fun updateSnapshot(snapshotJson: String) {
        val prefs = reactContext.getSharedPreferences(
            SwanGoTelemetryWidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        prefs.edit().putString(SwanGoTelemetryWidgetProvider.KEY_SNAPSHOT, snapshotJson).apply()

        val manager = AppWidgetManager.getInstance(reactContext)
        val component = ComponentName(reactContext, SwanGoTelemetryWidgetProvider::class.java)
        val ids = manager.getAppWidgetIds(component)
        if (ids.isNotEmpty()) {
            val intent = Intent(reactContext, SwanGoTelemetryWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            reactContext.sendBroadcast(intent)
        }
    }
}
`;

const WIDGET_BRIDGE_PACKAGE_KT = `package com.aldeon.swango.widget

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class SwanGoWidgetBridgePackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(SwanGoWidgetBridgeModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
`;

const IOS_WIDGET_SWIFT = `import WidgetKit
import SwiftUI

struct SwanGoSnapshot: Codable {
    var freeCashFormatted: String
    var surplusFormatted: String
    var trafficLight: String
    var nextBillSummary: String
    var privacyVeiled: Bool
}

struct SwanGoTelemetryEntry: TimelineEntry {
    let date: Date
    let snapshot: SwanGoSnapshot
}

struct SwanGoProvider: TimelineProvider {
    let appGroupId = "group.com.aldeon.swango"

    func placeholder(in context: Context) -> SwanGoTelemetryEntry {
        SwanGoTelemetryEntry(
            date: Date(),
            snapshot: SwanGoSnapshot(
                freeCashFormatted: "R$ 0,00",
                surplusFormatted: "Surplus: R$ 0,00",
                trafficLight: "GREEN",
                nextBillSummary: "No bills due",
                privacyVeiled: false
            )
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (SwanGoTelemetryEntry) -> Void) {
        completion(loadEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SwanGoTelemetryEntry>) -> Void) {
        let entry = loadEntry()
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }

    private func loadEntry() -> SwanGoTelemetryEntry {
        if let defaults = UserDefaults(suiteName: appGroupId),
           let raw = defaults.string(forKey: "telemetry_snapshot_json"),
           let data = raw.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(SwanGoSnapshot.self, from: data) {
            return SwanGoTelemetryEntry(date: Date(), snapshot: decoded)
        }
        return placeholder(in: Context())
    }
}
`;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

const withSwanGoWidget = (config) => {
  config = withEntitlementsPlist(config, (cfg) => {
    const groups = Array.isArray(cfg.modResults["com.apple.security.application-groups"])
      ? cfg.modResults["com.apple.security.application-groups"]
      : [];
    if (!groups.includes("group.com.aldeon.swango")) {
      groups.push("group.com.aldeon.swango");
    }
    cfg.modResults["com.apple.security.application-groups"] = groups;
    return cfg;
  });

  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;
    app.receiver = app.receiver || [];
    const receiverName = "com.aldeon.swango.widget.SwanGoTelemetryWidgetProvider";
    const exists = app.receiver.some((r) => r.$?.["android:name"] === receiverName);
    if (!exists) {
      app.receiver.push({
        $: {
          "android:name": receiverName,
          "android:exported": "false",
          "android:label": "SwanGo Telemetry",
        },
        "intent-filter": [
          {
            action: [{ $: { "android:name": "android.appwidget.action.APPWIDGET_UPDATE" } }],
          },
        ],
        "meta-data": [
          {
            $: {
              "android:name": "android.appwidget.provider",
              "android:resource": "@xml/swango_widget_info",
            },
          },
        ],
      });
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const importLine = "import com.aldeon.swango.widget.SwanGoWidgetBridgePackage";
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /package\s+[^\n]+\n/,
        (match) => `${match}${importLine}\n`
      );
    }
    if (!contents.includes("SwanGoWidgetBridgePackage()")) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        (match) => `${match}\n              add(SwanGoWidgetBridgePackage())`
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const resDir = path.join(root, "app", "src", "main", "res");
      const layoutDir = path.join(resDir, "layout");
      const drawableDir = path.join(resDir, "drawable");
      const xmlDir = path.join(resDir, "xml");
      const widgetSrcDir = path.join(
        root,
        "app",
        "src",
        "main",
        "java",
        "com",
        "aldeon",
        "swango",
        "widget"
      );

      ensureDir(layoutDir);
      ensureDir(drawableDir);
      ensureDir(xmlDir);
      ensureDir(widgetSrcDir);

      fs.writeFileSync(path.join(layoutDir, "widget_swango_telemetry.xml"), WIDGET_LAYOUT_XML, "utf8");
      fs.writeFileSync(path.join(drawableDir, "swango_widget_bg.xml"), WIDGET_BG_XML, "utf8");
      fs.writeFileSync(path.join(drawableDir, "swango_widget_pill.xml"), WIDGET_PILL_XML, "utf8");
      fs.writeFileSync(path.join(xmlDir, "swango_widget_info.xml"), WIDGET_INFO_XML, "utf8");
      fs.writeFileSync(path.join(widgetSrcDir, "SwanGoTelemetryWidgetProvider.kt"), WIDGET_PROVIDER_KT, "utf8");
      fs.writeFileSync(path.join(widgetSrcDir, "SwanGoWidgetBridgeModule.kt"), WIDGET_BRIDGE_MODULE_KT, "utf8");
      fs.writeFileSync(path.join(widgetSrcDir, "SwanGoWidgetBridgePackage.kt"), WIDGET_BRIDGE_PACKAGE_KT, "utf8");
      return cfg;
    },
  ]);

  config = withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const iosRoot = cfg.modRequest.platformProjectRoot;
      const widgetDir = path.join(iosRoot, "SwanGoWidgetExtension");
      ensureDir(widgetDir);
      fs.writeFileSync(path.join(widgetDir, "SwanGoWidget.swift"), IOS_WIDGET_SWIFT, "utf8");
      return cfg;
    },
  ]);

  return config;
};

module.exports = withSwanGoWidget;
