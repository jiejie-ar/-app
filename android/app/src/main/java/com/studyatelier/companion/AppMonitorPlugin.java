package com.studyatelier.companion;

import android.app.AppOpsManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppMonitor")
public class AppMonitorPlugin extends Plugin {

    private static final String CHANNEL_ID = "study_guard_alerts";

    private boolean checkUsageStatsPermission() {
        AppOpsManager appOps = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode = appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                getContext().getPackageName()
        );
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void hasUsagePermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", checkUsageStatsPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void openUsageSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void getForegroundApp(PluginCall call) {
        JSObject ret = new JSObject();
        if (!checkUsageStatsPermission()) {
            ret.put("granted", false);
            ret.put("packageName", "");
            call.resolve(ret);
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        String latestPkg = "";
        if (usm != null) {
            long end = System.currentTimeMillis();
            long begin = end - 30_000;
            UsageEvents events = usm.queryEvents(begin, end);
            UsageEvents.Event ev = new UsageEvents.Event();
            long latestTs = 0;
            while (events.hasNextEvent()) {
                events.getNextEvent(ev);
                if (ev.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED
                        || ev.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                    if (ev.getTimeStamp() >= latestTs) {
                        latestTs = ev.getTimeStamp();
                        latestPkg = ev.getPackageName();
                    }
                }
            }
        }
        ret.put("granted", true);
        ret.put("packageName", latestPkg);
        call.resolve(ret);
    }

    @PluginMethod
    public void sendAlertNotification(PluginCall call) {
        String title = call.getString("title", "小书灵防摸鱼提醒");
        String body = call.getString("body", "检测到正在使用娱乐应用，快回去学习吧！");

        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        "防摸鱼监督提醒",
                        NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(ch);
            }
            NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true);
            nm.notify(10086, builder.build());
        }
        call.resolve();
    }
}
