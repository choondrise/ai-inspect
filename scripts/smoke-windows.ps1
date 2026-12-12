$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path 'dist/windows/AI Inspect-win32-x64/AI Inspect.exe').Path
$profilePath = Join-Path $env:RUNNER_TEMP ([guid]::NewGuid().ToString())
$arguments = '--user-data-dir="' + $profilePath + '"'
function Start-InspectTest {
    $instance = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
    try {
        foreach ($attempt in 1..60) {
            Start-Sleep -Milliseconds 500
            $instance.Refresh()
            if ($instance.HasExited) { throw "Early exit $($instance.ExitCode)" }
            if ($instance.MainWindowTitle -eq 'AI Inspect' -and $instance.Responding) { return $instance }
        }
        throw 'No responsive AI Inspect window'
    } catch {
        if (!$instance.HasExited) { $instance.Kill($true) }
        throw
    }
}
foreach ($launch in 1..2) {
    $app = Start-InspectTest
    try {
        $other = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
        if (!$other.WaitForExit(15000)) { $other.Kill($true); throw 'Duplicate instance' }
        if (!$app.CloseMainWindow() -or !$app.WaitForExit(15000) -or $app.ExitCode -ne 0) { throw 'Close failed' }
        $bounds = Get-Content -Raw (Join-Path $profilePath 'window.json') | ConvertFrom-Json
        if ($bounds.width -lt 720 -or $bounds.height -lt 500) { throw 'Bad saved placement' }
        Write-Output "Packaged Windows launch $launch passed"
    } finally {
        if (!$app.HasExited) { $app.Kill($true) }
    }
}
