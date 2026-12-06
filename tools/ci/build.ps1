if(!(Test-Path -Path "C:/byond")){
    bash tools/ci/download_byond.sh
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    [System.IO.Compression.ZipFile]::ExtractToDirectory("C:/byond.zip", "C:/")
    Remove-Item C:/byond.zip
}

bash tools/build/build.sh -Werror

exit $LASTEXITCODE
