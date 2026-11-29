# Builds (and optionally deploys) the Spark program on Windows without admin rights.
# Bypasses cargo-build-sbf (which needs symlink privileges) by calling cargo directly
# with the Solana platform-tools toolchain.
#   .\build.ps1            -> build .so + regenerate IDL
#   .\build.ps1 deploy     -> build + deploy to devnet
$ErrorActionPreference = "Continue"
$pt = "$env:USERPROFILE\.local\share\solana\install\releases\1.18.26\solana-release\bin\sdk\sbf\dependencies\platform-tools"
$x  = "$env:USERPROFILE\xwin"

$env:LIB = "$x\crt\lib\x86_64;$x\sdk\lib\um\x86_64;$x\sdk\lib\ucrt\x86_64"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = "$pt\llvm\bin\lld-link.exe"
$env:CC_sbf_solana_solana = "$pt\llvm\bin\clang.exe"
$env:AR_sbf_solana_solana = "$pt\llvm\bin\llvm-ar.exe"
$env:CARGO_TARGET_SBF_SOLANA_SOLANA_RUSTFLAGS = "-C lto=no"
$env:RUSTUP_TOOLCHAIN = "solana"

cargo build --release --target sbf-solana-solana --manifest-path programs/spark/Cargo.toml
if ($LASTEXITCODE -ne 0) { Write-Host "BUILD FAILED" -ForegroundColor Red; exit 1 }
New-Item -ItemType Directory -Force target/deploy | Out-Null
& "$pt\llvm\bin\llvm-objcopy.exe" --strip-all target/sbf-solana-solana/release/spark.so target/deploy/spark.so
node scripts/gen-idl.js
Write-Host ("spark.so size: {0:N0} bytes" -f (Get-Item target/deploy/spark.so).Length)

if ($args -contains "deploy") {
    $size = (Get-Item target/deploy/spark.so).Length
    solana program deploy target/deploy/spark.so --program-id target/deploy/spark-keypair.json --max-len $size --url devnet
}
