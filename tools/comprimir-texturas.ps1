# Recomprime as texturas de textures/ para a web (JPEG): cor 1024 px, normal e rugosidade 512 px.
# Uso (na pasta posto24h):  powershell -File tools/comprimir-texturas.ps1
Add-Type -AssemblyName System.Drawing
$root = Join-Path $PSScriptRoot '..\textures'
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$plan = @{ 'diff.jpg' = @(1024, 72); 'nor.jpg' = @(512, 85); 'rough.jpg' = @(512, 70) }
Get-ChildItem $root -Recurse -Filter *.jpg | Where-Object { $plan.ContainsKey($_.Name) } | ForEach-Object {
  $size, $q = $plan[$_.Name]
  $src = [System.Drawing.Image]::FromFile($_.FullName)
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, 0, 0, $size, $size)
  $g.Dispose(); $src.Dispose()
  $p = New-Object System.Drawing.Imaging.EncoderParameters 1
  $p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$q)
  $tmp = "$($_.FullName).tmp"
  $bmp.Save($tmp, $enc, $p); $bmp.Dispose()
  Move-Item $tmp $_.FullName -Force
  "{0}/{1}  {2} KB" -f $_.Directory.Name, $_.Name, [math]::Round((Get-Item $_.FullName).Length / 1KB)
}
