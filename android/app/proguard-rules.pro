# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ---------------------------------------------------------------------------
# Release (R8) rules. Keep these narrow: no global keeps, no -dontwarn.
# ---------------------------------------------------------------------------

# Readable crash stack traces once de-obfuscated with mapping.txt.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Capacitor reads these annotations at runtime to find plugins and their
# methods, and loads plugin classes by name from capacitor.plugins.json.
-keepattributes RuntimeVisibleAnnotations,Signature

# Same rules as @capacitor/android's own consumer file, repeated here so the
# app does not silently depend on that file being shipped by the library.
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.Permission <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
}
-keep public class * extends com.getcapacitor.Plugin { *; }

# RevenueCat, Play Billing, AndroidX and Google Play services ship their own
# consumer rules; nothing is added for them here.
