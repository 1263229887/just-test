using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace AppLauncher
{
    class Program
    {
        // Shell32 COM 接口用于读取快捷方式
        [ComImport]
        [Guid("00021401-0000-0000-C000-000000000046")]
        class ShellLink { }

        [ComImport]
        [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        [Guid("000214F9-0000-0000-C000-000000000046")]
        interface IShellLink
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, int fFlags);
            void GetIDList(out IntPtr ppidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
            void GetHotkey(out short pwHotkey);
            void SetHotkey(short wHotkey);
            void GetShowCmd(out int piShowCmd);
            void SetShowCmd(int iShowCmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, int dwReserved);
            void Resolve(IntPtr hwnd, int fFlags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
        }

        [ComImport]
        [Guid("0000010b-0000-0000-C000-000000000046")]
        [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IPersistFile
        {
            void GetCurFile([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile);
            void IsDirty();
            void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, int dwMode);
            void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, [MarshalAs(UnmanagedType.Bool)] bool fRemember);
            void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
        }

        // Shell32 用于枚举 AppsFolder
        [ComImport]
        [Guid("13709620-C279-11CE-A49E-444553540000")]
        class Shell { }

        [ComImport]
        [Guid("D8F015C0-C278-11CE-A49E-444553540000")]
        [InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
        interface IShellDispatch
        {
            [return: MarshalAs(UnmanagedType.IDispatch)]
            object NameSpace([MarshalAs(UnmanagedType.Struct)] object vDir);
        }

        [ComImport]
        [Guid("BBCBDE60-C3FF-11CE-8350-444553540000")]
        [InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
        interface Folder
        {
            [return: MarshalAs(UnmanagedType.IDispatch)]
            object Items();
        }

        [ComImport]
        [Guid("744129E0-CBE5-11CE-8350-444553540000")]
        [InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
        interface FolderItems
        {
            int Count { get; }
            [return: MarshalAs(UnmanagedType.IDispatch)]
            object Item([MarshalAs(UnmanagedType.Struct)] object index);
        }

        [ComImport]
        [Guid("FAC32C80-CBE4-11CE-8350-444553540000")]
        [InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
        interface FolderItem
        {
            string Name { get; }
            string Path { get; }
            [return: MarshalAs(UnmanagedType.IDispatch)]
            object GetLink { get; }
            bool IsFolder { get; }
        }

        class AppInfo
        {
            public string Name;
            public string ShortcutPath;
            public string TargetPath;
            public string ExeName;
            public bool IsUWP;
        }

        static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;

            if (args.Length == 0)
            {
                Console.WriteLine("{\"success\":false,\"error\":\"No app name provided\"}");
                return;
            }

            // 解析参数
            bool findOnly = false;
            string searchTerm = null;
            
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--find-only")
                {
                    findOnly = true;
                }
                else if (searchTerm == null)
                {
                    searchTerm = args[i];
                }
            }

            if (string.IsNullOrEmpty(searchTerm))
            {
                Console.WriteLine("{\"success\":false,\"error\":\"No app name provided\"}");
                return;
            }
            
            try
            {
                var apps = CollectApps();
                var bestMatch = FindBestMatch(apps, searchTerm);

                if (bestMatch != null)
                {
                    // 简单转义JSON
                    string safeName = bestMatch.Name.Replace("\\", "\\\\").Replace("\"", "\\\"");
                    string safePath = (bestMatch.TargetPath ?? bestMatch.ShortcutPath ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");
                    string safeShortcutPath = (bestMatch.ShortcutPath ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");
                    string isUWP = bestMatch.IsUWP ? "true" : "false";
                    
                    if (findOnly)
                    {
                        // 仅查找，不启动
                        Console.WriteLine("{\"success\":true,\"appName\":\"" + safeName + "\",\"path\":\"" + safePath + "\",\"shortcutPath\":\"" + safeShortcutPath + "\",\"isUWP\":" + isUWP + "}");
                    }
                    else
                    {
                        // 查找并启动
                        if (bestMatch.IsUWP)
                        {
                            // 启动 UWP 应用
                            Process.Start("explorer.exe", "shell:AppsFolder\\" + bestMatch.ShortcutPath);
                        }
                        else
                        {
                            Process.Start(bestMatch.ShortcutPath);
                        }
                        Console.WriteLine("{\"success\":true,\"appName\":\"" + safeName + "\",\"path\":\"" + safePath + "\",\"shortcutPath\":\"" + safeShortcutPath + "\",\"isUWP\":" + isUWP + "}");
                    }
                }
                else
                {
                    Console.WriteLine("{\"success\":false,\"error\":\"No matching app found\"}");
                }
            }
            catch (Exception ex)
            {
                string safeError = ex.Message.Replace("\\", "\\\\").Replace("\"", "\\\"");
                Console.WriteLine("{\"success\":false,\"error\":\"" + safeError + "\"}");
            }
        }

        static List<AppInfo> CollectApps()
        {
            var apps = new List<AppInfo>();
            
            // 1. 搜索开始菜单快捷方式 (传统桌面应用)
            string[] startMenuPaths = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu) + "\\Programs",
                Environment.GetFolderPath(Environment.SpecialFolder.StartMenu) + "\\Programs"
            };

            foreach (var menuPath in startMenuPaths)
            {
                if (Directory.Exists(menuPath))
                {
                    foreach (var file in Directory.GetFiles(menuPath, "*.lnk", SearchOption.AllDirectories))
                    {
                        try
                        {
                            string targetPath = GetShortcutTarget(file);
                            string name = Path.GetFileNameWithoutExtension(file);
                            string exeName = "";
                            
                            if (!string.IsNullOrEmpty(targetPath))
                            {
                                exeName = Path.GetFileNameWithoutExtension(targetPath);
                            }

                            apps.Add(new AppInfo
                            {
                                Name = name,
                                ShortcutPath = file,
                                TargetPath = targetPath,
                                ExeName = exeName,
                                IsUWP = false
                            });
                        }
                        catch { }
                    }
                }
            }

            // 2. 搜索 UWP/Store 应用 (通过 shell:AppsFolder)
            try
            {
                CollectUWPApps(apps);
            }
            catch { }

            return apps;
        }

        static void CollectUWPApps(List<AppInfo> apps)
        {
            Type shellType = Type.GetTypeFromProgID("Shell.Application");
            if (shellType == null) return;

            dynamic shell = Activator.CreateInstance(shellType);
            // shell:AppsFolder 的 CSIDL 值
            dynamic folder = shell.NameSpace("shell:AppsFolder");
            if (folder == null) return;

            dynamic items = folder.Items();
            
            foreach (dynamic item in items)
            {
                try
                {
                    string name = item.Name;
                    string path = item.Path;
                    
                    // 跳过已存在的 .lnk 快捷方式
                    if (path != null && path.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
                        continue;

                    // 提取应用标识符作为 ExeName
                    string exeName = "";
                    if (path != null)
                    {
                        int lastBackslash = path.LastIndexOf('\\');
                        int exclamation = path.IndexOf('!');
                        if (exclamation > 0)
                        {
                            exeName = path.Substring(0, exclamation);
                            if (lastBackslash >= 0 && lastBackslash < exeName.Length)
                            {
                                exeName = exeName.Substring(lastBackslash + 1);
                            }
                        }
                        else
                        {
                            exeName = lastBackslash >= 0 ? path.Substring(lastBackslash + 1) : path;
                        }
                    }

                    apps.Add(new AppInfo
                    {
                        Name = name,
                        ShortcutPath = path,
                        TargetPath = path,
                        ExeName = exeName,
                        IsUWP = true
                    });
                }
                catch { }
            }
        }

        static string GetShortcutTarget(string shortcutPath)
        {
            try
            {
                IShellLink link = (IShellLink)new ShellLink();
                ((IPersistFile)link).Load(shortcutPath, 0);
                
                StringBuilder sb = new StringBuilder(260);
                link.GetPath(sb, sb.Capacity, IntPtr.Zero, 0);
                return sb.ToString();
            }
            catch
            {
                return "";
            }
        }

        static AppInfo FindBestMatch(List<AppInfo> apps, string searchTerm)
        {
            AppInfo bestMatch = null;
            int bestScore = 0;
            string searchLower = searchTerm.ToLower();

            foreach (var app in apps)
            {
                int score = CalculateMatchScore(app, searchLower);
                if (score > bestScore)
                {
                    bestScore = score;
                    bestMatch = app;
                }
            }

            // 至少要有30分才算匹配
            return bestScore >= 30 ? bestMatch : null;
        }

        static int CalculateMatchScore(AppInfo app, string searchTerm)
        {
            string nameLower = app.Name.ToLower();
            string exeLower = (app.ExeName ?? "").ToLower();
            string targetLower = (app.TargetPath ?? "").ToLower();

            // 优先级1: 显示名称完全匹配
            if (nameLower == searchTerm) return 100;

            // 优先级2: 可执行文件名完全匹配
            if (exeLower == searchTerm) return 95;

            // 优先级3: 显示名称以搜索词开头
            if (nameLower.StartsWith(searchTerm)) return 90;

            // 优先级4: 可执行文件名以搜索词开头
            if (exeLower.StartsWith(searchTerm)) return 88;

            // 优先级5: 显示名称包含搜索词
            if (nameLower.Contains(searchTerm))
            {
                int bonus = Math.Max(0, 20 - (nameLower.Length - searchTerm.Length));
                return 70 + bonus;
            }

            // 优先级6: 可执行文件名包含搜索词
            if (exeLower.Contains(searchTerm)) return 75;

            // 优先级7: 目标路径包含搜索词
            if (targetLower.Contains(searchTerm)) return 60;

            // 优先级8: 首字母缩写匹配 (如 "vsc" 匹配 "Visual Studio Code")
            string[] words = nameLower.Split(new char[] { ' ', '-', '_' }, StringSplitOptions.RemoveEmptyEntries);
            if (words.Length > 1)
            {
                StringBuilder acronym = new StringBuilder();
                foreach (var word in words)
                {
                    if (word.Length > 0) acronym.Append(word[0]);
                }
                if (acronym.ToString() == searchTerm) return 65;
            }

            // 优先级9: 字符顺序匹配
            int searchIndex = 0;
            foreach (char c in nameLower)
            {
                if (searchIndex < searchTerm.Length && c == searchTerm[searchIndex])
                {
                    searchIndex++;
                }
            }
            if (searchIndex == searchTerm.Length)
            {
                double ratio = (double)searchTerm.Length / Math.Max(1, nameLower.Length);
                return (int)(30 + ratio * 20);
            }

            return 0;
        }
    }
}
