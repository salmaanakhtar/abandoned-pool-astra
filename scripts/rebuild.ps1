param(
 [string]$Blender="C:\Program Files\Blender Foundation\Blender 5.2\blender.exe",
 [string]$Ba="ba.exe",
 [string]$Portable,
 [string]$BakuLib
)
$ErrorActionPreference="Stop"
$project=Split-Path $PSScriptRoot
function Assert-Stage([string]$stage) {
 if($LASTEXITCODE -ne 0){throw "$stage failed with $LASTEXITCODE"}
}
Push-Location $project
try {
 python scripts/surfaces.py
 Assert-Stage "Surface generation"
 & $Blender -b --factory-startup --python-exit-code 1 -P scripts/build.py
 Assert-Stage "Blender build and bake"
 python scripts/pack.py
 Assert-Stage "GLB packing"
 if($Portable){
  $env:Path="$BakuLib;$Portable\blender.shared;$Portable\blender.crt;$Portable;$env:Path"
  $env:BLENDER_SYSTEM_RESOURCES="$Portable\5.3"
  $env:BLENDER_SYSTEM_DATAFILES="$Portable\5.3\datafiles"
  $env:BLENDER_SYSTEM_SCRIPTS="$Portable\5.3\scripts"
 }
 & $Ba --session astra session.open "$project\Astra.blend"
 Assert-Stage "Baku open"
 & $Ba --session astra render.frame --engine CYCLES --device GPU --samples 64 --width 1920 --height 1080 --path "$project\preview.png"
 Assert-Stage "Baku render"
 & $Ba --session astra session.shutdown
 python -c "import cv2 as c;assert c.imwrite('site/cover.jpg',c.imread('preview.png'),[1,87])"
 Assert-Stage "Cover"
} finally { Pop-Location }
