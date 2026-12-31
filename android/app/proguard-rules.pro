# Keep Kotlinx Serialization metadata & generated serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.elvisai.chat.data.model.**$$serializer { *; }
-keepclassmembers class com.elvisai.chat.data.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.elvisai.chat.data.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# OkHttp optional platform annotations
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# Room entities
-keep class * extends androidx.room.RoomDatabase
-keep @androidx.room.Entity class *
