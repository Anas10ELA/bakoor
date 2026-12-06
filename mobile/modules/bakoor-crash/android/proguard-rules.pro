# Applied to the whole app when release builds are shrunk (R8).
#
# WorkManager (from expo-background-task, letter I) builds its Room database
# by reflection when the app starts; R8 removed WorkDatabase_Impl's
# constructor and Bakoor closed at once (bakoor-crash.txt, 6 Dec 2026:
# NoSuchMethodException androidx.work.impl.WorkDatabase_Impl.<init> []).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
# WorkManager also makes its workers and input mergers from saved class names.
-keep class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class * extends androidx.work.InputMerger { public <init>(); }

# Bakoor's own native modules (live block, Fajr alarm, crash note).
-keep class expo.modules.bakoorlive.** { *; }
-keep class expo.modules.bakooralarm.** { *; }
-keep class expo.modules.bakoorcrash.** { *; }
