using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;
[assembly: AssemblyTitle("PPT Rebuild")]
[assembly: AssemblyCompany("冰冰瓜瓜猫")]
[assembly: AssemblyProduct("PPT Rebuild · by 冰冰瓜瓜猫")]
[assembly: AssemblyVersion("11.0.0.0")]
class Ice {
 static Dictionary<string,byte[]> files = new Dictionary<string,byte[]>(StringComparer.Ordinal);
 static string prefix = "/"+Guid.NewGuid().ToString("N")+"/";
 static string host;
 static DateTime last=DateTime.UtcNow;
 static readonly string app=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PPTRebuild","11","PPTRebuild.exe");
 static readonly string shortcut=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"PPT Rebuild.lnk");
 static void Install(){
  if(MessageBox.Show("将安装到当前用户目录，并在桌面创建或更新「PPT Rebuild」快捷方式。\n图片和识别模型只在本机处理。启动后在默认浏览器中使用。\n\n"+app,"PPT Rebuild · by 冰冰瓜瓜猫",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
  Directory.CreateDirectory(Path.GetDirectoryName(app));
  File.Copy(Application.ExecutablePath,app,true);
  var shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")) as dynamic;
  dynamic lnk=shell.CreateShortcut(shortcut);
  lnk.TargetPath=app;lnk.Arguments="";lnk.WorkingDirectory=Path.GetDirectoryName(app);lnk.Save();
  Process.Start(app);
 }
 static void Send(object arg){
  using(TcpClient link=(TcpClient)arg)try{
   link.ReceiveTimeout=4500;link.SendTimeout=30000;
   using(var stream=link.GetStream()){
    var r=new StreamReader(stream,Encoding.ASCII);
    var line=r.ReadLine(); if(line==null||!line.StartsWith("GET "+prefix,StringComparison.Ordinal))return;
    string key=line.Split(' ')[1].Substring(prefix.Length).Split('?')[0];
    if(key=="")key="index.html";
    bool local=false;for(int i=0;i<60;i++){var h=r.ReadLine();if(String.IsNullOrEmpty(h))break;if(h.Equals("Host: "+host,StringComparison.OrdinalIgnoreCase))local=true;}
    byte[] body;
    if(!local||!files.TryGetValue(key,out body)){byte[] miss=Encoding.ASCII.GetBytes("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");stream.Write(miss,0,miss.Length);return;}
    last=DateTime.UtcNow;
    var mime="application/octet-stream";
    switch(Path.GetExtension(key)){
     case ".html":mime="text/html; charset=utf-8";break;
     case ".js":case ".mjs":mime="text/javascript; charset=utf-8";break;
     case ".json":case ".webmanifest":mime="application/json";break;
     case ".jpg":mime="image/jpeg";break;case ".png":mime="image/png";break;
     case ".txt":mime="text/plain; charset=utf-8";break;
    }
    byte[] head=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: "+mime+"\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: "+body.Length+"\r\n\r\n");
    stream.Write(head,0,head.Length);stream.Write(body,0,body.Length);
   }
  }catch(IOException){}catch(SocketException){}
 }
 [STAThread] static int Main(string[] args){
  bool batch=args.Length>0&&args[0]=="--convert";
  bool test=args.Length==2&&args[0]=="--test";
  try{
   if(!batch&&!test&&Path.GetFileName(Application.ExecutablePath).IndexOf("Setup",StringComparison.OrdinalIgnoreCase)>=0){Install();return 0;}
   using(var z=new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("Assets"),ZipArchiveMode.Read)){
    foreach(var e in z.Entries)using(var s=e.Open())using(var m=new MemoryStream()){s.CopyTo(m);files.Add(e.Name,m.ToArray());}
   }
   if(batch)return Batch.Run(new List<string>(args).GetRange(1,args.Length-1).ToArray(),files);
   TcpListener tcp=new TcpListener(IPAddress.Loopback,0);tcp.Start();
   host=tcp.LocalEndpoint.ToString();var url="http://"+host+prefix;
   if(test){using(var f=new StreamWriter(new FileStream(args[1],FileMode.CreateNew)))f.Write(url);}
   else Process.Start(url);
   using(var tray=new NotifyIcon()){
    bool quit=false;
    if(!test){tray.Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);tray.Text="PPT Rebuild · 右键退出";tray.ContextMenu=new ContextMenu(new MenuItem[]{new MenuItem("打开PPT Rebuild",delegate{Process.Start(url);}),new MenuItem("退出",delegate{quit=true;})});tray.Visible=true;}
    while(!quit&&(DateTime.UtcNow-last).TotalMinutes<(test?2:90)){
     if(tcp.Pending())ThreadPool.QueueUserWorkItem(Send,tcp.AcceptTcpClient());
     else {Application.DoEvents();Thread.Sleep(35);}
    }
    tray.Visible=false;
   }
   tcp.Stop();return 0;
  }catch(Exception e){if(batch){Console.Error.WriteLine(e.Message);return 1;}if(!test)MessageBox.Show(e.Message,"PPT Rebuild");else File.WriteAllText(args[1]+".error",e.ToString());return 1;}
 }
}
