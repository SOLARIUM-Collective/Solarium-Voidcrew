#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DeploymentDirectory
)

$ErrorActionPreference = 'Stop'

# Windows BYOND artifacts from rust-g 4.0.0 (5f0cdee748c) and Dreamluau 0.1.2
# (a99b5c343dc). Update pins from verified artifacts when upgrading.
$approvedLibraries = @(
    @{
        Name = 'rust_g.dll'
        Sha256 = 'D26988B371DAF9908CA19FF6665CD5A4D5CE4EAD8F23808C26228E6EFEEB9077'
        Required = $true
    }
    @{
        Name = 'dreamluau.dll'
        Sha256 = '8DDBE0029144F1D372B840B1A44B06318D2459697276B9C8DC48DABB9D914BFA'
        Required = $false
    }
)

foreach ($library in $approvedLibraries) {
    $dllPath = Join-Path $DeploymentDirectory $library.Name
    try {
        $dll = Get-Item -LiteralPath $dllPath -Force
    } catch [System.Management.Automation.ItemNotFoundException] {
        if ($library.Required) {
            throw
        }
        continue
    }

    if ($dll.PSIsContainer -or ($dll.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "[native-libraries] Expected a regular $($library.Name) file in the deployment directory."
    }

    $actualHash = (Get-FileHash -LiteralPath $dll.FullName -Algorithm SHA256).Hash
    if ($actualHash -ne $library.Sha256) {
        throw "[native-libraries] $($library.Name) SHA-256 does not match the approved Windows artifact."
    }
    Write-Host "[native-libraries] Verified deployment $($library.Name) SHA-256."
}
