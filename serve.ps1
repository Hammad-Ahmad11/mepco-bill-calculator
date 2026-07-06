# serve.ps1
# Zero-dependency static HTTP server via .NET HttpListener
# Serves current directory at http://localhost:3000/
# Usage: powershell -ExecutionPolicy Bypass -File serve.ps1

param([int]$Port = 3000)

$root     = $PSScriptRoot
$prefix   = "http://localhost:$Port/"
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host ""
Write-Host "  MEPCO Bill Calculator - Dev Server" -ForegroundColor Cyan
Write-Host "  Root : $root"   -ForegroundColor Gray
Write-Host "  URL  : $prefix" -ForegroundColor Green
Write-Host "  Ctrl+C to stop."  -ForegroundColor Gray
Write-Host ""

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.ico'  = 'image/x-icon'
  '.svg'  = 'image/svg+xml'
}

while ($listener.IsListening) {
  $ctx  = $listener.GetContext()
  $req  = $ctx.Request
  $resp = $ctx.Response

  $urlPath = $req.Url.AbsolutePath
  if ($urlPath -eq '/') { $urlPath = '/index.html' }

  $rel      = $urlPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
  $filePath = [System.IO.Path]::Combine($root, $rel)

  if ([System.IO.File]::Exists($filePath)) {
    $ext   = [System.IO.Path]::GetExtension($filePath).ToLower()
    $ct    = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
    $bytes = [System.IO.File]::ReadAllBytes($filePath)

    $resp.StatusCode      = 200
    $resp.ContentType     = $ct
    $resp.ContentLength64 = $bytes.Length
    $resp.Headers.Add('Access-Control-Allow-Origin', '*')
    $resp.OutputStream.Write($bytes, 0, $bytes.Length)
    Write-Host "  200  $urlPath" -ForegroundColor DarkGray
  }
  else {
    $resp.StatusCode  = 404
    $msg   = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
    $resp.OutputStream.Write($msg, 0, $msg.Length)
    Write-Host "  404  $urlPath" -ForegroundColor DarkYellow
  }

  $resp.OutputStream.Close()
}
