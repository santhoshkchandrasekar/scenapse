package app.scenapse.android;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * JS side: Capacitor.Plugins.WireRecorder
 *   start({ server, token, watchId? })  begins the pocket recording (foreground service)
 *   stop()                               ends it and sends what is left
 *   status()                             { on, take, rows, sent, pending, lastError, watchOpen, watchTitle, wirePaused, screenOffSeen, elapsedMs }
 *   batteryStatus() / openBatterySettings()   Samsung and others may pause apps that are not exempt
 *   addListener('status', cb)            fired on every change while the app is open
 *   alertPermission() / requestAlertPermission()   { state: granted | ask | denied } for notifications
 *   postAlert({ id, title, body })       one local notification, never the same id twice -> { posted }
 *   scheduleAlerts({ alerts:[{ id, title, body, atMs }] })   the whole list of booked Watch reminders -> { set }
 *   pushOn({ server, token }) / pushOff()   wakes from the push service, so alerts arrive with the app closed -> { on }
 *   bodySources()                        what can record right now: heart-rate sensor set, earbud head tracker present
 *   scanHeartRate()                      8 s Bluetooth scan for heart-rate sensors: { devices: [{ name, address }] }
 *   setHeartRate({ address, name })      remember one sensor; it records with every Watch from then on
 *   forgetHeartRate()
 *   armKnock({ windowMs, watchId })     listen for the double tap in the pocket (needs start() first); on a hit the
 *                                        phone buzzes, the service POSTs /arm itself and fires 'knock' { peaks, how }
 *   disarmKnock()                        stop listening ('knockEnd' { reason } fires on stop or when the window lapses)
 *   setArmed()                           Start now was pressed (the page POSTed /arm): stop listening, show armed
 *   knockLog() -> { text }               the tuning log (CSV), shareKnockLog() opens the share sheet with it
 *   takeLaunchLink() -> { url }          the scenapse:// link the app was opened with ("" if none), once;
 *                                        later links while open arrive as the event 'link' { url }
 *   requestBatteryExemption()            one system dialog: "let Scenapse run in the background?" (falls back to the list)
 *   healthLog() -> { text, path }        the diary of stalls, restarts and losses; shareHealthLog() opens the share sheet
 * status() also carries the health of the recording: gaps, gapMs, maxGapMs, hz, sensorRestarts, resumes,
 * droppedRows, storageFreeMb, batteryPct, powerSave, unrestricted, pocket ("near" | "far" | ""), inCall.
 * A Watch interrupted by a kill is carried on by itself when the app comes back to the screen.
 */
@CapacitorPlugin(
    name = "WireRecorder",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "bluetooth", strings = { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "btlegacy", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class WireRecorderPlugin extends Plugin {

    @Override
    public void load() { Plugins.recorder = this; }

    @Override
    protected void handleOnDestroy() { if (Plugins.recorder == this) Plugins.recorder = null; }

    /** The app is on screen: if Android killed a recording mid-Watch, carry the same Watch on now. */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        RecorderService.resumeIfInterrupted(getContext());
    }

    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        PowerManager pm = getContext().getSystemService(PowerManager.class);
        if (pm.isIgnoringBatteryOptimizations(getContext().getPackageName())) { call.resolve(); return; }
        try {
            getContext().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (Exception e) {
            openBatterySettings(call);
        }
    }

    @PluginMethod
    public void healthLog(PluginCall call) {
        JSObject o = new JSObject();
        o.put("text", new HealthLog(RecorderService.healthLogFile(getContext())).tail(64 * 1024));
        o.put("path", RecorderService.healthLogFile(getContext()).getAbsolutePath());
        call.resolve(o);
    }

    @PluginMethod
    public void shareHealthLog(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, "Scenapse recording diary")
            .putExtra(Intent.EXTRA_TEXT, new HealthLog(RecorderService.healthLogFile(getContext())).tail(48 * 1024));
        Intent chooser = Intent.createChooser(send, "Share the recording diary");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);
        call.resolve();
    }

    @PluginMethod
    public void start(PluginCall call) {
        String server = call.getString("server", "");
        String token = call.getString("token", "");
        if (server.isEmpty() || token.isEmpty()) { call.reject("Sign in first (server and token are needed)."); return; }
        if (!server.startsWith("http")) { call.reject("Server address must start with http:// or https://"); return; }
        // The recording works without the notification permission, but on Android 13+ the viewer then
        // cannot see that it is running or end it from the shade, so ask once.
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotif");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void afterNotif(PluginCall call) { begin(call); }

    private void begin(PluginCall call) {
        Boolean pulse = call.getBoolean("pulse");   // the viewer's pulse consent; absent = unchanged
        if (pulse != null) getContext().getSharedPreferences(RecorderService.PREFS, android.content.Context.MODE_PRIVATE)
            .edit().putBoolean(RecorderService.PREF_PULSE, pulse).apply();
        Long w = call.getLong("watchId");
        RecorderService.start(getContext(), call.getString("server"), call.getString("token"), w == null ? -1 : w);
        call.resolve(snapshot());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RecorderService.stop(getContext());
        call.resolve(snapshot());
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(snapshot()); }

    /** Open an https page in the phone's default browser (Profile sheet: "Open Scenapse on the web"). */
    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.toLowerCase(java.util.Locale.ROOT).startsWith("https://")) { call.reject("https links only"); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("No browser to open it"); }
    }

    /** For "Report a bug": the phone model, Android release and this app's version. */
    @PluginMethod
    public void appInfo(PluginCall call) {
        JSObject o = new JSObject();
        o.put("device", (Build.MANUFACTURER + " " + Build.MODEL).trim());
        o.put("os", "Android " + Build.VERSION.RELEASE);
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            o.put("versionName", pi.versionName);
            o.put("versionCode", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) { o.put("versionName", "?"); }
        call.resolve(o);
    }

    /** The consent choices, kept on the phone so the recorder honours them: { pulse }. */
    @PluginMethod
    public void setConsent(PluginCall call) {
        Boolean pulse = call.getBoolean("pulse");
        if (pulse != null) getContext().getSharedPreferences(RecorderService.PREFS, android.content.Context.MODE_PRIVATE)
            .edit().putBoolean(RecorderService.PREF_PULSE, pulse).apply();
        call.resolve(snapshot());
    }

    /** Every token was revoked (password reset or account deleted): stop, and drop the chunks waiting to upload. */
    @PluginMethod
    public void signedOut(PluginCall call) {
        RecorderService.stop(getContext());
        Push.off(getContext());
        int n = RecorderService.dropPending(getContext());
        JSObject o = snapshot(); o.put("dropped", n);
        call.resolve(o);
    }

    // ---------- the double tap ----------

    @PluginMethod
    public void armKnock(PluginCall call) {
        Long w = call.getLong("watchId");
        Long win = call.getLong("windowMs");
        RecorderService.armKnock(win == null ? 120_000L : Math.max(5_000L, Math.min(win, 10 * 60_000L)), w == null ? -1 : w);
        call.resolve(snapshot());
    }

    @PluginMethod
    public void disarmKnock(PluginCall call) { RecorderService.disarmKnock(); call.resolve(snapshot()); }

    @PluginMethod
    public void setArmed(PluginCall call) { RecorderService.markArmed(); call.resolve(snapshot()); }

    private String readLog(int maxLines) {
        java.io.File f = RecorderService.knockLogFile(getContext());
        if (!f.exists()) return "";
        java.util.ArrayDeque<String> q = new java.util.ArrayDeque<>();
        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader(f))) {
            String head = r.readLine(), l;
            while ((l = r.readLine()) != null) { q.addLast(l); if (q.size() > maxLines) q.removeFirst(); }
            return (head == null ? "" : head + "\n") + String.join("\n", q);
        } catch (Exception e) { return ""; }
    }

    @PluginMethod
    public void knockLog(PluginCall call) {
        JSObject o = new JSObject();
        o.put("text", readLog(2000));
        o.put("path", RecorderService.knockLogFile(getContext()).getAbsolutePath());
        call.resolve(o);
    }

    @PluginMethod
    public void shareKnockLog(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, "Scenapse double tap log")
            .putExtra(Intent.EXTRA_TEXT, readLog(400));
        Intent chooser = Intent.createChooser(send, "Share the double tap log");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);
        call.resolve();
    }

    /** 'knock' { peaks: [{ ms, peak, durMs, gapMs, decision }], how: "knock" }, same shape as the iOS app. */
    void pushKnock(java.util.List<String> lines) {
        JSObject o = new JSObject();
        JSArray a = new JSArray();
        for (String l : lines) {
            String[] f = l.split(",");
            if (f.length < 6) continue;
            JSObject k = new JSObject();
            try {
                k.put("ms", Long.parseLong(f[0]));
                k.put("peak", Double.parseDouble(f[2]));
                k.put("durMs", Long.parseLong(f[3]));
                k.put("gapMs", Long.parseLong(f[4]));
                k.put("decision", f[5]);
            } catch (NumberFormatException e) { continue; }
            a.put(k);
        }
        o.put("peaks", a);
        o.put("how", "knock");
        notifyListeners("knock", o, true);
        pushStatus();
    }

    /** 'knockEnd' { reason: "timeout" | "stopped" }: the window closed without a double tap. */
    void pushKnockEnd(String reason) {
        JSObject o = new JSObject();
        o.put("reason", reason);
        notifyListeners("knockEnd", o);
        pushStatus();
    }

    // ---------- scenapse:// links ----------

    @PluginMethod
    public void takeLaunchLink(PluginCall call) {
        JSObject o = new JSObject();
        String u = Plugins.launchLink;
        Plugins.launchLink = null;
        o.put("url", u == null ? "" : u);
        call.resolve(o);
    }

    void pushLink(String url) {
        JSObject o = new JSObject();
        o.put("url", url);
        notifyListeners("link", o, true);
    }

    @PluginMethod
    public void batteryStatus(PluginCall call) {
        PowerManager pm = getContext().getSystemService(PowerManager.class);
        JSObject o = new JSObject();
        o.put("unrestricted", pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        o.put("maker", Build.MANUFACTURER);
        o.put("powerSave", pm.isPowerSaveMode());
        call.resolve(o);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        // The general list screen needs no special permission (Play restricts the direct request one).
        Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); }
        catch (Exception e) {
            Intent app = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(app);
        }
        call.resolve();
    }

    // ---------- body sources beyond the phone ----------

    @PluginMethod
    public void bodySources(PluginCall call) {
        android.content.SharedPreferences p = getContext().getSharedPreferences(RecorderService.PREFS, android.content.Context.MODE_PRIVATE);
        JSObject o = new JSObject();
        o.put("hrName", p.getString(RecorderService.PREF_HR_NAME, ""));
        o.put("hrAddress", p.getString(RecorderService.PREF_HR_ADDR, ""));
        o.put("headTracker", RecorderService.headTrackerPresent(getContext()));
        o.put("headTrackerSupported", Build.VERSION.SDK_INT >= 33);
        call.resolve(o);
    }

    private String btAlias() { return Build.VERSION.SDK_INT >= 31 ? "bluetooth" : "btlegacy"; }

    @PluginMethod
    public void scanHeartRate(PluginCall call) {
        if (getPermissionState(btAlias()) != PermissionState.GRANTED) { requestPermissionForAlias(btAlias(), call, "afterBt"); return; }
        doScan(call);
    }

    @PermissionCallback
    private void afterBt(PluginCall call) {
        if (getPermissionState(btAlias()) != PermissionState.GRANTED) { call.reject("Bluetooth permission was not allowed."); return; }
        doScan(call);
    }

    @SuppressLint("MissingPermission")
    private void doScan(PluginCall call) {
        BluetoothManager bm = getContext().getSystemService(BluetoothManager.class);
        BluetoothAdapter ad = bm == null ? null : bm.getAdapter();
        if (ad == null) { call.reject("This phone has no Bluetooth."); return; }
        if (!ad.isEnabled()) { call.reject("Turn Bluetooth on first."); return; }
        BluetoothLeScanner sc = ad.getBluetoothLeScanner();
        if (sc == null) { call.reject("Bluetooth scanning is not available."); return; }
        final Map<String, String> found = Collections.synchronizedMap(new LinkedHashMap<>());
        final ScanCallback cb = new ScanCallback() {
            @Override public void onScanResult(int type, ScanResult r) {
                String name = r.getScanRecord() != null ? r.getScanRecord().getDeviceName() : null;
                if (name == null) name = "Heart-rate sensor";
                found.put(r.getDevice().getAddress(), name);
            }
        };
        ScanFilter f = new ScanFilter.Builder().setServiceUuid(new ParcelUuid(RecorderService.HR_SERVICE)).build();
        ScanSettings st = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
        sc.startScan(Collections.singletonList(f), st, cb);
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try { sc.stopScan(cb); } catch (Exception ignored) {}
            JSArray list = new JSArray();
            synchronized (found) {
                for (Map.Entry<String, String> e : found.entrySet()) {
                    JSObject d = new JSObject();
                    d.put("address", e.getKey());
                    d.put("name", e.getValue());
                    list.put(d);
                }
            }
            JSObject o = new JSObject();
            o.put("devices", list);
            call.resolve(o);
        }, 8_000);
    }

    @PluginMethod
    public void setHeartRate(PluginCall call) {
        String a = call.getString("address", "");
        if (!BluetoothAdapter.checkBluetoothAddress(a)) { call.reject("Not a Bluetooth address."); return; }
        getContext().getSharedPreferences(RecorderService.PREFS, android.content.Context.MODE_PRIVATE).edit()
            .putString(RecorderService.PREF_HR_ADDR, a).putString(RecorderService.PREF_HR_NAME, call.getString("name", "Heart-rate sensor")).apply();
        call.resolve();
    }

    @PluginMethod
    public void forgetHeartRate(PluginCall call) {
        getContext().getSharedPreferences(RecorderService.PREFS, android.content.Context.MODE_PRIVATE).edit()
            .remove(RecorderService.PREF_HR_ADDR).remove(RecorderService.PREF_HR_NAME).apply();
        call.resolve();
    }

    // ---------- notifications a page asks for (Alerts.java; Profile, Notifications) ----------

    private String alertState() {
        if (Build.VERSION.SDK_INT >= 33) {
            PermissionState st = getPermissionState("notifications");
            if (st == PermissionState.DENIED) return "denied";
            if (st != PermissionState.GRANTED) return "ask";          // not asked yet
        }
        return Alerts.allowed(getContext()) ? "granted" : "denied";
    }

    @PluginMethod
    public void alertPermission(PluginCall call) {
        JSObject o = new JSObject();
        o.put("state", alertState());
        call.resolve(o);
    }

    @PluginMethod
    public void requestAlertPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterAlertPerm");
            return;
        }
        alertPermission(call);
    }

    @PermissionCallback
    private void afterAlertPerm(PluginCall call) { alertPermission(call); }

    @PluginMethod
    public void postAlert(PluginCall call) {
        JSObject o = new JSObject();
        o.put("posted", Alerts.post(getContext(), call.getString("id", ""), call.getString("title", ""), call.getString("body", "")));
        call.resolve(o);
    }

    @PluginMethod
    public void scheduleAlerts(PluginCall call) {
        JSArray list = call.getArray("alerts", new JSArray());
        JSObject o = new JSObject();
        o.put("set", Alerts.schedule(getContext(), list));
        call.resolve(o);
    }

    // ---------- push: notifications that arrive with Scenapse closed (Push.java) ----------

    /** The page hands over the phone's sign-in after it loads; the app then tells the server where it can be woken. */
    @PluginMethod
    public void pushOn(PluginCall call) {
        JSObject o = new JSObject();
        o.put("on", Push.on(getContext(), call.getString("server", ""), call.getString("token", "")));
        call.resolve(o);
    }

    /** Signed out: forget the sign-in kept for wakes, and the address the push service gave this install. */
    @PluginMethod
    public void pushOff(PluginCall call) {
        Push.off(getContext());
        call.resolve();
    }

    void pushStatus() { notifyListeners("status", snapshot()); }

    private JSObject snapshot() {
        RecorderService.Status s = RecorderService.status;
        JSObject o = new JSObject();
        o.put("on", s.on);
        o.put("take", s.take);
        o.put("rows", s.rows);
        o.put("sent", s.sent);
        o.put("pending", s.pending);
        o.put("lastError", s.lastError);
        o.put("consentNeeded", s.consentNeeded);
        o.put("watchOpen", s.watchOpen);
        o.put("wirePaused", s.wirePaused);
        o.put("watchTitle", s.watchTitle);
        o.put("screenOffSeen", s.screenOffSeen);
        o.put("hrName", s.hrName);
        o.put("hrState", s.hrState);
        o.put("hrBpm", s.hrBpm);
        o.put("hrRows", s.hrRows);
        o.put("headOn", s.headOn);
        o.put("headRows", s.headRows);
        o.put("wristRows", s.wristRows);
        o.put("watchBpm", s.watchBpm);
        o.put("knockWaiting", s.knockWaiting);
        o.put("armed", s.armed);
        o.put("knockHits", s.knockHits);
        o.put("knockPeaks", s.knockPeaks);
        o.put("gaps", s.gaps);
        o.put("gapMs", s.gapMs);
        o.put("maxGapMs", s.maxGapMs);
        o.put("hz", s.hz);
        o.put("sensorRestarts", s.sensorRestarts);
        o.put("resumes", s.resumes);
        o.put("droppedRows", s.droppedRows);
        o.put("storageFreeMb", s.storageFreeMb);
        o.put("batteryPct", s.batteryPct);
        o.put("powerSave", s.powerSave);
        o.put("unrestricted", s.unrestricted);
        o.put("pocket", s.pocket);
        o.put("inCall", s.inCall);
        o.put("elapsedMs", s.startedMs > 0 ? System.currentTimeMillis() - s.startedMs : 0);
        return o;
    }
}
