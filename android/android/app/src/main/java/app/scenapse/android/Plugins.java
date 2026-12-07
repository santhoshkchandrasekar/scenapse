package app.scenapse.android;

/** Lets the service tell the plugin (if the app is open) that the status changed. */
final class Plugins {
    static volatile WireRecorderPlugin recorder;
    /** The scenapse:// link the app was opened with, until the page takes it. */
    static volatile String launchLink;
    static void link(String url) {
        if (url == null || !url.startsWith("scenapse://")) return;
        launchLink = url;
        WireRecorderPlugin p = recorder;
        if (p != null) p.pushLink(url);
    }
    private Plugins() {}
    static void emit() {
        WireRecorderPlugin p = recorder;
        if (p != null) p.pushStatus();
    }
}
