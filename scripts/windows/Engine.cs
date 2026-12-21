using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace AgenticTailor {
public class Profile {
 public string id,n,user,database,name;
 public int port,pgPort;
}
public sealed class Engine {
 public readonly string Root;
 public Profile P;
 public Action<int,string> Report=delegate{};
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 readonly UTF8Encoding utf=new UTF8Encoding(false);
 public const string Site="https://agentic-tailor.vercel.app/commerciale";
 public Engine(string root){
  Root=Path.GetFullPath(root);
  ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
  if(File.Exists(F("profile.json"))){
   P=json.Deserialize<Profile>(File.ReadAllText(F("profile.json")));
   if(P.n!="AT_"+Guid.Parse(P.id).ToString("N").Substring(0,12)||P.pgPort<1024||P.pgPort>65535||P.port<1024||P.port>65535)
    throw new Exception("Profilo non valido. Nessun dato modificato.");
  }
 }
 public string F(string file){return Path.Combine(Root,file);}
 public bool Ready { get{return File.Exists(F("initialized"))&&P!=null;} }
 public bool Registered {get{return Ready&&File.Exists(F("registered"));}}
 public string Address {get{return "http://127.0.0.1:"+P.port+"/";}}
 static string Q(string value){return "\""+value+"\"";}
 static string Hex(byte[] value){return BitConverter.ToString(value).Replace("-","");}
 static int Port(int first){
  for(int p=first;p<first+100;p++){
   var l=new TcpListener(IPAddress.Loopback,p);
   try{l.ExclusiveAddressUse=true;l.Start();return p;}catch(SocketException){}finally{l.Stop();}
  }
  throw new Exception("Nessuna porta locale disponibile.");
 }
 string Secret(string file){
  string path=F(file+".dpapi");
  if(!File.Exists(path)){
   if(Ready||Directory.Exists(F("cluster")))throw new Exception("Manca la chiave locale. Usa il profilo Windows originale.");
   byte[] bytes=new byte[32];using(var rng=RandomNumberGenerator.Create())rng.GetBytes(bytes);
   File.WriteAllBytes(path,ProtectedData.Protect(bytes,null,DataProtectionScope.CurrentUser));
  }
  return Hex(ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser));
 }
 void Tool(string url,string checksum,string prefix,string destination,int start,int end){
  if(File.Exists(F(destination+@"\.complete")))return;
  string archive=F(destination+".zip");
  if(!File.Exists(archive)){
   using(var web=new WebClient()){
    web.DownloadProgressChanged+=(s,e)=>Report(start+(end-start)*e.ProgressPercentage/100,
      "Download "+destination+"   ·   "+e.ProgressPercentage+"%");
    web.DownloadFileTaskAsync(new Uri(url),archive+".part").GetAwaiter().GetResult();
   }
   File.Move(archive+".part",archive);
  }
  using(var sha=SHA256.Create())using(var file=File.OpenRead(archive)){
   if(Hex(sha.ComputeHash(file))!=checksum){file.Close();File.Delete(archive);throw new Exception("Verifica del pacchetto "+destination+" non riuscita. Riprova.");}
  }
  Report(end,"Preparazione di "+destination);
  using(var zip=ZipFile.OpenRead(archive))Extract(zip,prefix,F(destination));
  File.WriteAllText(F(destination+@"\.complete"),checksum);
  File.Delete(archive);
 }
 static void Extract(ZipArchive zip,string prefix,string target){
  string root=Path.GetFullPath(target)+Path.DirectorySeparatorChar;
  foreach(var entry in zip.Entries){
   var name=entry.FullName.Replace('\\','/');
   if(!name.StartsWith(prefix,StringComparison.Ordinal)||name.EndsWith("/"))continue;
   name=name.Substring(prefix.Length);
   if(prefix=="pgsql/"&&!name.StartsWith("bin/")&&!name.StartsWith("lib/")&&!name.StartsWith("share/")&&!name.EndsWith(".txt"))continue;
   if(prefix.StartsWith("node-")&&name!="node.exe"&&name!="LICENSE")continue;
   string path=Path.GetFullPath(Path.Combine(root,name));
   if(!path.StartsWith(root,StringComparison.OrdinalIgnoreCase)||name.Contains(":"))throw new InvalidDataException();
   Directory.CreateDirectory(Path.GetDirectoryName(path));
   entry.ExtractToFile(path,true);
  }
 }
 ProcessStartInfo Command(string file,string args){
  var si=new ProcessStartInfo(F(file),args){WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true};
  foreach(string key in new[]{"NODE_OPTIONS","NODE_PATH","PGHOST","PGPORT","PGUSER","PGDATA","PGPASSWORD","PGSERVICE","PGOPTIONS","PGSSLMODE","PGDATABASE","PGSERVICEFILE","COMPANY_TEST_MODE","COMPANY_REGISTRATION_CODE","POSTGRES_ADMIN_PASSWORD","NODE_TLS_REJECT_UNAUTHORIZED"})si.EnvironmentVariables.Remove(key);
  si.EnvironmentVariables["PATH"]=F(@"PostgreSQL\bin")+";"+Environment.SystemDirectory+";"+Environment.GetFolderPath(Environment.SpecialFolder.Windows);
  return si;
 }
 int Run(ProcessStartInfo si,string input=null,bool quiet=false){
  si.RedirectStandardInput=input!=null;
  bool capture=!si.FileName.EndsWith("pg_ctl.exe");
  si.RedirectStandardError=capture;
  si.RedirectStandardOutput=capture;
  if(capture)si.StandardErrorEncoding=utf;
  using(var child=Process.Start(si)){
   var error=capture?child.StandardError.ReadToEndAsync():null;
   if(capture)child.BeginOutputReadLine();
   if(input!=null){child.StandardInput.WriteLine(input);child.StandardInput.Close();}
   if(!child.WaitForExit(120000))throw new Exception("Tempo scaduto. Verifica lo stato prima di riprovare.");
   if(!quiet&&child.ExitCode!=0){
    var msg=capture?error.Result.Trim():"";
    if(msg.Length>0&&msg.Length<400&&(si.FileName.EndsWith("node.exe")||si.FileName.EndsWith("initdb.exe")))throw new Exception(msg);
    throw new Exception("Errore di "+Path.GetFileName(si.FileName)+" ("+child.ExitCode+"). Controlla lo spazio disponibile e il registro locale.");
   }
   return child.ExitCode;
  }
 }
 public void Prepare(string name){
  name=name.Trim();
  if(name.Length==0||name.Length>120||System.Text.RegularExpressions.Regex.IsMatch(name,@"[\x00-\x1f]"))throw new Exception("Inserisci la ragione sociale.");
  if(P==null){
   if(Directory.Exists(Root)&&Directory.GetFileSystemEntries(Root).Length>0)throw new Exception("Cartella aziendale già presente. Nessun file sovrascritto.");
   Directory.CreateDirectory(Root);
   string id=Guid.NewGuid().ToString(),n="AT_"+id.Replace("-","").Substring(0,12);
   P=new Profile{id=id,name=name,n=n,user="at_"+n.ToLowerInvariant(),database="AgenticTailor_"+n,port=Port(4313),pgPort=Port(55432)};
   Save();
  }
  if(Ready){StartDatabase();return;}
  if(new DriveInfo(Path.GetPathRoot(Root)).AvailableFreeSpace<1800000000L)throw new Exception("Servono almeno 1,8 GB di spazio libero.");
  Report(2,"Preparazione dell’applicazione");
  using(var stream=typeof(Engine).Assembly.GetManifestResourceStream("runtime.zip"))
  using(var zip=new ZipArchive(stream,ZipArchiveMode.Read))Extract(zip,"",F("runtime"));
  Tool("https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip","4263B6F719B291CEEC663D4416100E745429F3981E76EB97D362409E635E3366","node-v22.24.0-win-x64/","Node",4,15);
  Tool("https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64-binaries.zip","A8CC32B7B87F849FE02F53A07A08F5F3FEA1941BD607D347F1454E0502806A08","pgsql/","PostgreSQL",17,67);
  Report(72,"Inizializzazione del database privato");
  string owner=Secret("owner");Secret("database");Secret("license");
  if(!Directory.Exists(F("cluster"))){
   string fresh="cluster-"+Guid.NewGuid().ToString("N");
   string passwordFile=F(fresh+".tmp");
   var acl=new System.Security.AccessControl.FileSecurity();
   acl.SetAccessRuleProtection(true,false);
   acl.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(
    System.Security.Principal.WindowsIdentity.GetCurrent().User,System.Security.AccessControl.FileSystemRights.FullControl,
    System.Security.AccessControl.AccessControlType.Allow));
   try{
    using(var file=new FileStream(passwordFile,FileMode.CreateNew,System.Security.AccessControl.FileSystemRights.Write,FileShare.None,4096,FileOptions.None,acl)){
     byte[] bytes=utf.GetBytes(owner+"\n");file.Write(bytes,0,bytes.Length);
    }
    Run(Command(@"PostgreSQL\bin\initdb.exe","-D "+Q(F(fresh))+" -U postgres --pwfile="+Q(passwordFile)+" -A scram-sha-256 --locale=C -E UTF8"));
   }finally{File.Delete(passwordFile);}
   Directory.Move(F(fresh),F("cluster"));
  }
  StartDatabase();
  Report(83,"Creazione del profilo aziendale");
  var init=Node("init");init.EnvironmentVariables["POSTGRES_ADMIN_PASSWORD"]=owner;
  Run(init);File.WriteAllText(F("initialized"),P.id);
  Report(88,"Database pronto");
 }
 void Save(){
  Directory.CreateDirectory(F(P.n));
  foreach(var path in new[]{F("profile.json"),F(P.n+@"\profile.json")}){
   File.WriteAllText(path+".new",json.Serialize(P),utf);
   if(File.Exists(path))File.Replace(path+".new",path,null);else File.Move(path+".new",path);
  }
 }
 public void StartDatabase(){
  string pg=@"PostgreSQL\bin\pg_ctl.exe",data="-D "+Q(F("cluster"));
  if(Run(Command(pg,"status "+data),null,true)==0)return;
  P.pgPort=Port(P.pgPort);Save();
  Run(Command(pg,"start "+data+" -l "+Q(F("postgres.log"))+" -o "+Q("-h 127.0.0.1 -p "+P.pgPort)+" -w -t 60"));
 }
 ProcessStartInfo Node(string mode){
  string script=mode=="app"?@"runtime\scripts\company-local.mjs":@"runtime\scripts\company-enroll.mjs";
  var si=Command(@"Node\node.exe",Q(F(script))+" "+(mode=="app"?P.n:Q(F("profile.json"))+" "+mode));
  si.EnvironmentVariables["COMPANY_DB"]=Secret("database");
  si.EnvironmentVariables["COMPANY_KEY"]=Secret("license");
  si.EnvironmentVariables["COMPANY_INSTALL_ROOT"]=Root;
  return si;
 }
 public void Register(string code){
  if(!Ready)throw new Exception("Completa prima la configurazione locale.");
  if(Registered)return;
  code=code.Trim().ToUpperInvariant();
  if(!System.Text.RegularExpressions.Regex.IsMatch(code,"^[A-F0-9]{32}$"))throw new Exception("Inserisci il codice di 32 caratteri.");
  Report(91,"Registrazione su Vercel");
  StartDatabase();
  var si=Node("register");si.EnvironmentVariables["COMPANY_REGISTRATION_CODE"]=code;
  Run(si);File.WriteAllText(F("registered"),P.id);
 }
 bool Alive(){
  try{
   var r=(HttpWebRequest)WebRequest.Create(Address+"health/installation");r.Proxy=null;r.AllowAutoRedirect=false;r.Timeout=650;
   using(var response=r.GetResponse())using(var reader=new StreamReader(response.GetResponseStream()))return reader.ReadToEnd()==P.id;
  }catch{return false;}
 }
 public void Start(){
  if(!Registered)throw new Exception("Registrazione mancante.");
  StartDatabase();
  if(Alive())return;
  P.port=Port(P.port);Save();
  using(var child=Process.Start(Node("app"))){
   for(int i=0;i<60;i++){
    Thread.Sleep(250);
    if(child.HasExited)break;
    if(Alive())return;
   }
  }
  throw new Exception("Avvio dell’applicazione non confermato.");
 }
 public void Shortcut(){
  string target=F("AgenticTailor.exe");
  if(!String.Equals(typeof(Engine).Assembly.Location,target,StringComparison.OrdinalIgnoreCase))File.Copy(typeof(Engine).Assembly.Location,target,true);
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  var desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
  dynamic shortcut=shell.CreateShortcut(Path.Combine(desktop,"Agentic Tailor - Azienda.lnk"));
  shortcut.TargetPath=target;shortcut.Arguments="--open";shortcut.WorkingDirectory=Root;shortcut.Save();
 }
}
}
