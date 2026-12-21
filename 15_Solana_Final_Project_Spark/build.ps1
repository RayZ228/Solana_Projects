# Builds (and optionally deploys) the Spark program for sBPFv3 on Windows without admin rights.
# Uses Anza platform-tools v1.59 directly (Solana Devnet 4.5+ sBPFv3 standard).
#   .\build.ps1            -> build sBPFv3 .so + regenerate IDL
#   .\build.ps1 deploy     -> build + deploy to devnet
$ErrorActionPreference = "Continue"
$pt = "$env:USERPROFILE\.cache\solana\v1.59\platform-tools"
$agave = "$env:USERPROFILE\.local\share\solana\install\releases\2.2.14\solana-release\bin"
$x = "$env:USERPROFILE\xwin"

$env:LIB = "$x\crt\lib\x86_64;$x\sdk\lib\um\x86_64;$x\sdk\lib\ucrt\x86_64"
$env:RUSTC = "$pt\rust\bin\rustc.exe"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = "$pt\llvm\bin\lld-link.exe"
$env:CC_sbpfv3_solana_solana = "$pt\llvm\bin\clang.exe"
$env:AR_sbpfv3_solana_solana = "$pt\llvm\bin\llvm-ar.exe"
$env:CARGO_TARGET_SBPFV3_SOLANA_SOLANA_RUSTFLAGS = "-C lto=no"
$env:PATH = "$pt\rust\bin;$pt\llvm\bin;$agave;$env:PATH"

cargo build --release --target sbpfv3-solana-solana --manifest-path programs/spark/Cargo.toml
if ($LASTEXITCODE -ne 0) { Write-Host "BUILD FAILED" -ForegroundColor Red; exit 1 }
New-Item -ItemType Directory -Force target/deploy | Out-Null
Copy-Item -Force target/sbpfv3-solana-solana/release/spark.so target/deploy/spark.so
node scripts/gen-idl.js
Write-Host ("spark.so size: {0:N0} bytes" -f (Get-Item target/deploy/spark.so).Length)

if ($args -contains "deploy") {
    & "$agave\solana.exe" program deploy target/deploy/spark.so --program-id target/deploy/spark-keypair.json --skip-feature-verify --url devnet
}
