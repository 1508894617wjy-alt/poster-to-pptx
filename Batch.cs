using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Linq;
using System.Threading;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
// Offline local tasks. No browser automation hooks, account data or remote dependencies.
class Batch {
 static string url,host,output,source,root,options;
 static string key="/"+Guid.NewGuid().ToString("N")+"/";
 static volatile int result=2;
 static Dictionary<string,byte[]> assets;
 static readonly JavaScriptSerializer js=new JavaScriptSerializer();
 static byte[] utf(string t){return new UTF8Encoding(false).GetBytes(t);}
 static void Reply(Stream s, byte[] b,string type){
  var h=utf("HTTP/1.1 200 OK\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nContent-Type: "+type+"\r\nContent-Length: "+b.Length+"\r\n\r\n");
  s.Write(h,0,h.Length);s.Write(b,0,b.Length);
 }
 static string Mime(string n){
  switch(Path.GetExtension(n).ToLowerInvariant()){
   case ".html":return "text/html; charset=utf-8";case ".js":case ".mjs":return "text/javascript";
   case ".png":return "image/png";case ".jpg":case ".jpeg":return "image/jpeg";case ".webp":return "image/webp";
   case ".json":case ".webmanifest":return "application/json";case ".txt":return "text/plain; charset=utf-8";default:return "application/octet-stream";
  }
 }
 static void Send(object obj){
  using(var c=(TcpClient)obj)try{
   c.ReceiveTimeout=30000;c.SendTimeout=30000;
   using(var s=c.GetStream()){
    var a=new StringBuilder();
    for(int k=0;k<16384;k++){
     int b=s.ReadByte();if(b<0)return;a.Append((char)b);if(b==10&&k>=3&&a[k-1]==13&&a[k-2]==10&&a[k-3]==13)break;
    }
    string[] h=a.ToString().Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
    if(h.Length==0||!h.Any(z=>z.Equals("Host: "+host,StringComparison.OrdinalIgnoreCase)))return;
    var line=h[0].Split(' ');if(line.Length!=3||!line[1].StartsWith(key,StringComparison.Ordinal))return;
    string n=line[1].Substring(key.Length).Split('?')[0];if(n.Length==0)n="index.html";
    if(line[0]=="GET"){
     if(n=="input"&&source!=null){Reply(s,File.ReadAllBytes(source),Mime(source));return;}
     if(n=="job.json"&&options!=null){Reply(s,utf(options),"application/json");return;}
     byte[] bytes;
     if(assets.TryGetValue(n,out bytes)){Reply(s,bytes,Mime(n));return;}
     byte[] miss=utf("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");s.Write(miss,0,miss.Length);return;
    }
    if(output==null||line[0]!="POST"||result!=2||!h.Any(z=>z.Equals("Origin: http://"+host,StringComparison.OrdinalIgnoreCase))||
      !Regex.IsMatch(n,@"^out\.(pptx|error|json|(?:clean|removed|art-[0-9]{1,3}|subject-[0-9]{1,3})\.png)$"))return;
    int len;string size=h.FirstOrDefault(t=>t.StartsWith("Content-Length:",StringComparison.OrdinalIgnoreCase));
    if(size==null||!int.TryParse(size.Substring(15),out len)||len<=0||len>150000000)return;
    byte[] buf=new byte[len];for(int offset=0;offset<len;){int got=s.Read(buf,offset,len-offset);if(got<=0)return;offset+=got;}
    if(n=="out.error"){Console.Error.WriteLine(Encoding.UTF8.GetString(buf));result=1;}
    else{
     string path=output+(n=="out.pptx"?"":n.Substring(3));
     using(var f=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))f.Write(buf,0,len);
     if(n=="out.pptx"){result=0;Console.WriteLine(output);}
    }
    Reply(s,utf("ok"),"text/plain");
   }
  }catch(IOException e){if(e is DirectoryNotFoundException||e is PathTooLongException||e is IOException&&(e.HResult&0xffff)==80){Console.Error.WriteLine(e.Message);result=1;}}
   catch(Exception e){Console.Error.WriteLine(e.Message);result=1;}
 }
 static string Browser(){
  foreach(var f in new[]{Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.LocalApplicationData}){
   foreach(string rel in new[]{@"Microsoft\Edge\Application\msedge.exe",@"Google\Chrome\Application\chrome.exe"}){
    var p=Path.Combine(Environment.GetFolderPath(f),rel);if(File.Exists(p))return p;
   }
  }
  throw new Exception("需要近期 Windows Edge 或 Chrome。");
 }
 public static int Run(string[] args,Dictionary<string,byte[]> embedded=null){
  if(embedded!=null)assets=embedded;
  else{
  root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"site");
  var f=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"assets.json");
  var hashes=js.Deserialize<Dictionary<string,string>>(File.ReadAllText(f));
  assets=new Dictionary<string,byte[]>(StringComparer.Ordinal);
  using(var digest=System.Security.Cryptography.SHA256.Create()){
   foreach(var entry in hashes){
    if(!Regex.IsMatch(entry.Key,@"^[A-Za-z0-9][\w.-]+$"))throw new Exception("组件名错误");
    byte[] b=File.ReadAllBytes(Path.Combine(root,entry.Key));
    if(BitConverter.ToString(digest.ComputeHash(b)).Replace("-","").ToLowerInvariant()!=entry.Value)throw new Exception("组件不完整 "+entry.Key);
    assets.Add(entry.Key,b);
   }
  }
  }
  var browser=Browser();
  if(args.Length==1&&args[0]=="--check"){Console.WriteLine("OK / "+assets.Count+" / "+browser);return 0;}
  bool web=args.Length==0||(args.Length==1&&args[0]=="--web");
  if(!web){
   if(args.Length<2)throw new Exception("PPT-Rebuild.exe input.png output.pptx [--highest] [--art x,y,w,h] [--box x,y,w,h]");
   source=Path.GetFullPath(args[0]);output=Path.GetFullPath(args[1]);
   if(!Regex.IsMatch(source,@"(?i)\.(png|jpe?g|webp)$")||new FileInfo(source).Length>25000000)throw new Exception("仅支持 25 MB 以内的 PNG、JPG、WebP");
   if(!output.EndsWith(".pptx",StringComparison.OrdinalIgnoreCase)||File.Exists(output)||File.Exists(output+".json"))throw new Exception("请指定未用过的 .pptx 路径");
   var boxes=new List<int[]>();var art=new List<int[]>();bool high=false;object edits=null;
   for(int j=2;j<args.Length;j++){
    string k=args[j];
    if(k=="--highest")high=true;
    else if(k=="--edits"&&j+1<args.Length)edits=js.DeserializeObject(File.ReadAllText(args[++j]));
    else if((k=="--art"||k=="--box")&&j+1<args.Length&&Regex.IsMatch(args[j+1],@"^\d+,\d+,\d+,\d+$")){
     (k=="--art"?art:boxes).Add(args[++j].Split(',').Select(Int32.Parse).ToArray());
    }else throw new Exception("参数错误 "+k);
   }
   if(high&&Directory.Exists(Path.GetDirectoryName(output))&&Directory.GetFiles(Path.GetDirectoryName(output),Path.GetFileName(output)+".*.png").Length>0)throw new Exception("请换一个新文件名以保护已有预览");
   Directory.CreateDirectory(Path.GetDirectoryName(output));
   options=js.Serialize(new {boxes,art,high,edits});
   assets["index.html"]=utf(Encoding.UTF8.GetString(assets["index.html"]).Replace("</html>","<script src=\"job.js\"></script></html>"));
  }
  var listener=new TcpListener(IPAddress.Loopback,0);listener.Start();host=listener.LocalEndpoint.ToString();url="http://"+host+key;
  Process proc=null;var temp=Path.Combine(Path.GetTempPath(),"PPT-Rebuild-"+Guid.NewGuid().ToString("N"));
  try{
   if(web){Console.WriteLine("关闭此窗口可退出离线版");Process.Start(url);}
   else{
    var start=new ProcessStartInfo(browser,"--headless=new --no-first-run --no-default-browser-check --disable-background-networking --disable-sync --disable-extensions --user-data-dir=\""+temp+"\" "+url+"?batch");
    start.UseShellExecute=false;start.CreateNoWindow=true;proc=Process.Start(start);
   }
   DateTime timeout=DateTime.UtcNow.AddSeconds(web?5400:300);
   while(result==2&&DateTime.UtcNow<timeout){
    if(proc!=null&&proc.HasExited)break;
    if(listener.Pending())ThreadPool.QueueUserWorkItem(Send,listener.AcceptTcpClient());else Thread.Sleep(12);
   }
   if(result==2&&!web)throw new Exception("本地引擎未能完成转换，请检查浏览器和图片。");
   return web?0:result;
  }finally{
   listener.Stop();
   if(proc!=null){if(!proc.WaitForExit(1200))proc.Kill();proc.WaitForExit(3000);proc.Dispose();}
   if(!web)for(int i=0;i<5;i++)try{if(Directory.Exists(temp))Directory.Delete(temp,true);break;}catch(IOException){Thread.Sleep(250);}catch(UnauthorizedAccessException){break;}
  }
 }
 static int Main(string[] args){try{Console.OutputEncoding=new UTF8Encoding(false);return Run(args);}catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}}
}
