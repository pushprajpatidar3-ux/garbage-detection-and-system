param(
    [switch]$CompileOnly,
    [switch]$RunOnly
)

$ErrorActionPreference = "Stop"
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectDir

# Prefer direct JDK binaries over Oracle javapath shims
$JavaHome = $env:JAVA_HOME
if (-not $JavaHome -or -not (Test-Path (Join-Path $JavaHome "bin\javac.exe"))) {
    $JdkCandidate = Get-ChildItem "C:\Program Files\Java" -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path (Join-Path $_.FullName "bin\javac.exe") } |
        Sort-Object Name -Descending |
        Select-Object -First 1
    if ($JdkCandidate) {
        $JavaHome = $JdkCandidate.FullName
    }
}

$JavacExe = if ($JavaHome -and (Test-Path (Join-Path $JavaHome "bin\javac.exe"))) {
    Join-Path $JavaHome "bin\javac.exe"
} else {
    "javac"
}
$JavaExe = if ($JavaHome -and (Test-Path (Join-Path $JavaHome "bin\java.exe"))) {
    Join-Path $JavaHome "bin\java.exe"
} else {
    "java"
}

# If Maven is installed on PATH, use it when running
$mvnCmd = Get-Command mvn -ErrorAction SilentlyContinue
if ($mvnCmd -and -not $CompileOnly -and -not $RunOnly) {
    Write-Host "Maven detected; running with mvn spring-boot:run..."
    & mvn spring-boot:run
    exit $LASTEXITCODE
}

$M2 = Join-Path $env:USERPROFILE ".m2\repository"
$JarRelPaths = @(
    "org\springframework\boot\spring-boot\3.3.5\spring-boot-3.3.5.jar",
    "org\springframework\boot\spring-boot-autoconfigure\3.3.5\spring-boot-autoconfigure-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter\3.3.5\spring-boot-starter-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter-web\3.3.5\spring-boot-starter-web-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter-json\3.3.5\spring-boot-starter-json-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter-logging\3.3.5\spring-boot-starter-logging-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter-tomcat\3.3.5\spring-boot-starter-tomcat-3.3.5.jar",
    "org\springframework\boot\spring-boot-starter-data-mongodb\3.3.5\spring-boot-starter-data-mongodb-3.3.5.jar",
    "org\springframework\spring-aop\6.1.14\spring-aop-6.1.14.jar",
    "org\springframework\spring-beans\6.1.14\spring-beans-6.1.14.jar",
    "org\springframework\spring-context\6.1.14\spring-context-6.1.14.jar",
    "org\springframework\spring-core\6.1.14\spring-core-6.1.14.jar",
    "org\springframework\spring-expression\6.1.14\spring-expression-6.1.14.jar",
    "org\springframework\spring-jcl\6.1.14\spring-jcl-6.1.14.jar",
    "org\springframework\spring-tx\6.1.14\spring-tx-6.1.14.jar",
    "org\springframework\spring-web\6.1.14\spring-web-6.1.14.jar",
    "org\springframework\spring-webmvc\6.1.14\spring-webmvc-6.1.14.jar",
    "org\springframework\data\spring-data-commons\3.3.5\spring-data-commons-3.3.5.jar",
    "org\springframework\data\spring-data-mongodb\4.3.5\spring-data-mongodb-4.3.5.jar",
    "org\springframework\security\spring-security-crypto\6.3.4\spring-security-crypto-6.3.4.jar",
    "org\apache\tomcat\embed\tomcat-embed-core\10.1.31\tomcat-embed-core-10.1.31.jar",
    "org\apache\tomcat\embed\tomcat-embed-el\10.1.31\tomcat-embed-el-10.1.31.jar",
    "org\apache\tomcat\embed\tomcat-embed-websocket\10.1.31\tomcat-embed-websocket-10.1.31.jar",
    "com\fasterxml\jackson\core\jackson-annotations\2.17.2\jackson-annotations-2.17.2.jar",
    "com\fasterxml\jackson\core\jackson-core\2.17.2\jackson-core-2.17.2.jar",
    "com\fasterxml\jackson\core\jackson-databind\2.17.2\jackson-databind-2.17.2.jar",
    "com\fasterxml\jackson\datatype\jackson-datatype-jdk8\2.17.2\jackson-datatype-jdk8-2.17.2.jar",
    "com\fasterxml\jackson\datatype\jackson-datatype-jsr310\2.17.2\jackson-datatype-jsr310-2.17.2.jar",
    "com\fasterxml\jackson\module\jackson-module-parameter-names\2.17.2\jackson-module-parameter-names-2.17.2.jar",
    "ch\qos\logback\logback-classic\1.5.11\logback-classic-1.5.11.jar",
    "ch\qos\logback\logback-core\1.5.11\logback-core-1.5.11.jar",
    "org\slf4j\slf4j-api\2.0.16\slf4j-api-2.0.16.jar",
    "org\slf4j\jul-to-slf4j\2.0.16\jul-to-slf4j-2.0.16.jar",
    "org\apache\logging\log4j\log4j-api\2.23.1\log4j-api-2.23.1.jar",
    "org\apache\logging\log4j\log4j-to-slf4j\2.23.1\log4j-to-slf4j-2.23.1.jar",
    "org\yaml\snakeyaml\2.2\snakeyaml-2.2.jar",
    "jakarta\annotation\jakarta.annotation-api\2.1.1\jakarta.annotation-api-2.1.1.jar",
    "io\micrometer\micrometer-commons\1.13.6\micrometer-commons-1.13.6.jar",
    "io\micrometer\micrometer-observation\1.13.6\micrometer-observation-1.13.6.jar",
    "org\mongodb\bson\5.0.1\bson-5.0.1.jar",
    "org\mongodb\bson-record-codec\5.0.1\bson-record-codec-5.0.1.jar",
    "org\mongodb\mongodb-driver-core\5.0.1\mongodb-driver-core-5.0.1.jar",
    "org\mongodb\mongodb-driver-sync\5.0.1\mongodb-driver-sync-5.0.1.jar",
    "io\jsonwebtoken\jjwt-api\0.12.6\jjwt-api-0.12.6.jar",
    "io\jsonwebtoken\jjwt-impl\0.12.6\jjwt-impl-0.12.6.jar",
    "io\jsonwebtoken\jjwt-jackson\0.12.6\jjwt-jackson-0.12.6.jar",
    "com\cloudinary\cloudinary-core\1.39.0\cloudinary-core-1.39.0.jar",
    "com\cloudinary\cloudinary-http45\1.39.0\cloudinary-http45-1.39.0.jar",
    "org\apache\httpcomponents\httpclient\4.5.13\httpclient-4.5.13.jar",
    "org\apache\httpcomponents\httpcore\4.4.16\httpcore-4.4.16.jar",
    "org\apache\httpcomponents\httpmime\4.5.13\httpmime-4.5.13.jar",
    "commons-codec\commons-codec\1.16.1\commons-codec-1.16.1.jar",
    "commons-io\commons-io\2.11.0\commons-io-2.11.0.jar",
    "org\apache\commons\commons-lang3\3.12.0\commons-lang3-3.12.0.jar",
    "commons-logging\commons-logging\1.2\commons-logging-1.2.jar"
)

$Jars = @()
foreach ($rel in $JarRelPaths) {
    $full = Join-Path $M2 $rel
    if (-not (Test-Path $full)) {
        throw "Missing required JAR in local Maven cache: $full"
    }
    $Jars += $full
}

$ClassesDir = Join-Path $ProjectDir "target\classes"
$ClassPath = $Jars -join ";"

if (-not $RunOnly) {
    if (Test-Path $ClassesDir) {
        Remove-Item -Recurse -Force $ClassesDir
    }
    New-Item -ItemType Directory -Force -Path $ClassesDir | Out-Null

    $JavaFiles = Get-ChildItem -Path (Join-Path $ProjectDir "src\main\java") -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName
    $SourcesArgFile = Join-Path $ProjectDir "target\sources.txt"
    $CpArgFile = Join-Path $ProjectDir "target\classpath.txt"

    $JavaFiles | ForEach-Object { '"' + ($_ -replace '\\', '/') + '"' } | Set-Content -Encoding ASCII $SourcesArgFile
    @("-cp", ('"' + ($ClassPath -replace '\\', '/') + '"')) | Set-Content -Encoding ASCII $CpArgFile

    Write-Host "Compiling $($JavaFiles.Count) Java source files using $JavacExe..."
    & $JavacExe --release 21 -encoding UTF-8 -parameters -d $ClassesDir "@$CpArgFile" "@$SourcesArgFile"
    if ($LASTEXITCODE -ne 0) {
        throw "Java compilation failed with exit code $LASTEXITCODE"
    }

    $ResourcesDir = Join-Path $ProjectDir "src\main\resources"
    if (Test-Path $ResourcesDir) {
        Copy-Item -Recurse -Force "$ResourcesDir\*" $ClassesDir
    }

    Write-Host "Compilation succeeded -> $ClassesDir"
    if ($CompileOnly) {
        exit 0
    }
}

$RunCp = "$ClassesDir;$ClassPath"
Write-Host "Starting Garbage Detection and System Java Server using $JavaExe..."
& $JavaExe --enable-native-access=ALL-UNNAMED -cp $RunCp com.safai.SafaiApplication
exit $LASTEXITCODE
