# 在源文件目录内生成单文件离线版。
$ErrorActionPreference = 'Stop'
function Read-MineLogicSource([string]$Name) {
    Get-Content -LiteralPath (Join-Path $PSScriptRoot $Name) -Raw -Encoding utf8
}
$html = Read-MineLogicSource 'index.html'
$html = $html.Replace('<link rel="stylesheet" href="style.css">', "<style>`n$(Read-MineLogicSource 'style.css')`n</style>")
foreach ($file in 'solver.js', 'app.js') {
    $html = $html.Replace(('<script src="{0}"></script>' -f $file), "<script>`n$(Read-MineLogicSource $file)`n</script>")
}
Set-Content -LiteralPath (Join-Path $PSScriptRoot '14种扫雷变体求解器.html') -Value $html -Encoding utf8

