// ResponsiveLint for Android, no-device mode: a test-time library. Tests render the app's real Compose
// layout on the JVM with Robolectric native graphics, sweep sizes, font scales and themes, and write
// snapshots that `responsivelint android <dir>` turns into findings.
plugins { id("com.android.library"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose") }
android {
    namespace = "dev.responsivelint.android"
    compileSdk = 36
    defaultConfig { minSdk = 23 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    // The fixture's strings get en-XA and ar-XB pseudo-locales, for the longer-text sweep.
    buildTypes { getByName("debug") { isPseudoLocalesEnabled = true } }
    testOptions { unitTests.isIncludeAndroidResources = true
        unitTests.all { it.systemProperty("responsivelint.out", rootProject.file("../.responsivelint/android").absolutePath) } }
}
dependencies {
    api("androidx.compose.ui:ui:1.9.0")
    api("androidx.compose.foundation:foundation:1.9.0")
    api("androidx.activity:activity-compose:1.9.0")
    api("org.robolectric:robolectric:4.16.1")
    api("junit:junit:4.13.2")
    testImplementation("androidx.compose.material3:material3:1.3.2")
}
