# Windows 应用搜索启动脚本
# 用法: powershell -ExecutionPolicy Bypass -File search-and-launch.ps1 -AppName "钉钉"

param(
    [Parameter(Mandatory=$true)]
    [string]$AppName
)

# 设置输出编码为 UTF-8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# 收集所有应用
$allApps = @()

# 1. 搜索开始菜单快捷方式 (传统桌面应用)
$startMenuPaths = @(
    "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"
)

foreach ($path in $startMenuPaths) {
    if (Test-Path $path) {
        Get-ChildItem -Path $path -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
            $shell = New-Object -ComObject WScript.Shell
            $shortcut = $shell.CreateShortcut($_.FullName)
            $targetPath = $shortcut.TargetPath
            
            # 提取可执行文件名（不含扩展名）
            $exeName = ""
            if ($targetPath) {
                $exeName = [System.IO.Path]::GetFileNameWithoutExtension($targetPath)
            }
            
            $allApps += [PSCustomObject]@{
                Name = $_.BaseName
                Path = $_.FullName
                Target = $targetPath
                ExeName = $exeName
                Type = "Shortcut"
            }
        }
    }
}

# 2. 搜索 UWP/Store 应用 (使用 Get-StartApps)
try {
    $startApps = Get-StartApps -ErrorAction SilentlyContinue
    foreach ($app in $startApps) {
        # 排除已经添加的快捷方式
        if ($app.AppID -and $app.AppID -notlike "*.lnk") {
            # 从 AppID 提取可能的名称
            $appIdName = $app.AppID -replace '.*\\', '' -replace '!.*', ''
            
            $allApps += [PSCustomObject]@{
                Name = $app.Name
                Path = $app.AppID
                Target = $app.AppID
                ExeName = $appIdName
                Type = "UWP"
            }
        }
    }
} catch {
    # Get-StartApps 可能在某些系统上不可用，忽略错误
}

# 3. 模糊匹配函数 - 计算相似度
function Get-MatchScore {
    param($App, $SearchTerm)
    
    $searchTermLower = $SearchTerm.ToLower()
    $appNameLower = $App.Name.ToLower()
    $exeNameLower = if ($App.ExeName) { $App.ExeName.ToLower() } else { "" }
    $targetLower = if ($App.Target) { $App.Target.ToLower() } else { "" }
    
    # === 优先级1: 显示名称完全匹配 ===
    if ($appNameLower -eq $searchTermLower) {
        return 100
    }
    
    # === 优先级2: 可执行文件名完全匹配 ===
    if ($exeNameLower -eq $searchTermLower) {
        return 95
    }
    
    # === 优先级3: 显示名称以搜索词开头 ===
    if ($appNameLower.StartsWith($searchTermLower)) {
        return 90
    }
    
    # === 优先级4: 可执行文件名以搜索词开头 ===
    if ($exeNameLower.StartsWith($searchTermLower)) {
        return 88
    }
    
    # === 优先级5: 显示名称包含搜索词 ===
    if ($appNameLower.Contains($searchTermLower)) {
        $lengthBonus = [Math]::Max(0, 20 - ($appNameLower.Length - $searchTermLower.Length))
        return 70 + $lengthBonus
    }
    
    # === 优先级6: 可执行文件名包含搜索词 ===
    if ($exeNameLower.Contains($searchTermLower)) {
        return 75
    }
    
    # === 优先级7: 目标路径包含搜索词 ===
    if ($targetLower.Contains($searchTermLower)) {
        return 60
    }
    
    # === 优先级8: 搜索词包含在显示名称的单词中 ===
    # 例如 "vscode" 匹配 "Visual Studio Code" (v-s-code)
    $words = $appNameLower -split '\s+'
    $acronym = ($words | ForEach-Object { $_.Substring(0, [Math]::Min(1, $_.Length)) }) -join ''
    if ($acronym -eq $searchTermLower -or $acronym.Contains($searchTermLower)) {
        return 65
    }
    
    # === 优先级9: 宽松的字符顺序匹配 ===
    # 检查搜索词的字符是否按顺序出现在名称中
    $searchIndex = 0
    $nameChars = $appNameLower.ToCharArray()
    foreach ($char in $nameChars) {
        if ($searchIndex -lt $searchTermLower.Length -and $char -eq $searchTermLower[$searchIndex]) {
            $searchIndex++
        }
    }
    if ($searchIndex -eq $searchTermLower.Length) {
        # 根据匹配的紧凑程度给分
        $ratio = $searchTermLower.Length / [Math]::Max(1, $appNameLower.Length)
        return [Math]::Floor(30 + $ratio * 20)
    }
    
    return 0
}

# 4. 查找最佳匹配
$bestMatch = $null
$bestScore = 0

foreach ($app in $allApps) {
    $score = Get-MatchScore -App $app -SearchTerm $AppName
    if ($score -gt $bestScore) {
        $bestScore = $score
        $bestMatch = $app
    }
}

# 5. 启动应用
if ($bestMatch -and $bestScore -ge 30) {
    try {
        if ($bestMatch.Type -eq "UWP") {
            # 启动 UWP 应用
            Start-Process "explorer.exe" -ArgumentList "shell:AppsFolder\$($bestMatch.Path)"
        } else {
            # 启动快捷方式
            Start-Process -FilePath $bestMatch.Path
        }
        
        # 输出结果 JSON
        $result = @{
            success = $true
            appName = $bestMatch.Name
            score = $bestScore
        } | ConvertTo-Json -Compress
        
        Write-Output $result
        exit 0
    } catch {
        $result = @{
            success = $false
            error = $_.Exception.Message
        } | ConvertTo-Json -Compress
        
        Write-Output $result
        exit 1
    }
} else {
    # 没有找到匹配项
    $result = @{
        success = $false
        error = "No matching app found for: $AppName"
    } | ConvertTo-Json -Compress
    
    Write-Output $result
    exit 1
}
