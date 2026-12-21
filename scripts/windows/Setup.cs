using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Reflection;
[assembly:AssemblyTitle("Agentic Tailor · Installazione aziendale")]
[assembly:AssemblyProduct("Agentic Tailor")]
[assembly:AssemblyVersion("0.1.20.0")]
[assembly:AssemblyFileVersion("0.1.20.0")]
namespace AgenticTailor {
public sealed class Setup:Form {
 readonly Color navy=Color.FromArgb(17,40,67),teal=Color.FromArgb(0,105,95),muted=Color.FromArgb(68,88,109);
 readonly Engine engine;
 readonly Label[] steps=new Label[3];
 readonly Label heading,description,caption,info,notice;
 readonly TextBox field;
 readonly Button next,cancel;
 readonly LinkLabel online;
 readonly ProgressBar bar;
 int step;
 bool working;
 string company;
 static Font Face(float size,bool bold=false){return new Font("Segoe UI",size,bold?FontStyle.Bold:FontStyle.Regular);}
 T Put<T>(T c,int x,int y,int width,int height) where T:Control{
  c.SetBounds(x,y,width,height);Controls.Add(c);return c;
 }
 Label TextAt(string text,int x,int y,int w,int h,float points,Color color,bool bold=false){
  return Put(new Label{Text=text,Font=Face(points,bold),ForeColor=color,UseMnemonic=false,BackColor=Color.Transparent},x,y,w,h);
 }
 public Setup(Engine engine,bool open){
  this.engine=engine;company=engine.P==null?"":engine.P.name;
  AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
  ClientSize=new Size(780,486);Text="Agentic Tailor  ·  Installazione aziendale";Font=Face(10);
  FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;StartPosition=FormStartPosition.CenterScreen;
  BackColor=Color.White;ForeColor=navy;DoubleBuffered=true;
  var icon=Icon.ExtractAssociatedIcon(typeof(Setup).Assembly.Location);if(icon!=null)Icon=icon;
  var rail=Put(new Panel{BackColor=navy},0,0,222,486);
  var logo=new PictureBox{BackColor=Color.White,SizeMode=PictureBoxSizeMode.Zoom};
  using(var stream=typeof(Setup).Assembly.GetManifestResourceStream("brand.png"))
  using(var img=new Bitmap(stream))logo.Image=img.Clone(new Rectangle(0,0,img.Height,img.Height),System.Drawing.Imaging.PixelFormat.Format32bppArgb);
  Put(logo,24,29,44,44);logo.Parent=rail;
  var title=TextAt("Agentic Tailor",76,39,144,36,13,Color.White,true);title.BackColor=navy;title.Parent=rail;
  string[] names={"Azienda","Installazione","Registrazione"};
  for(int i=0;i<3;i++){
   var l=TextAt("   0"+(i+1)+"     "+names[i],14,142+53*i,194,44,10,Color.White,true);
   l.TextAlign=ContentAlignment.MiddleLeft;l.BackColor=navy;steps[i]=l;l.Parent=rail;
  }
  var version=TextAt("Windows x64   /   0.1.20",26,441,190,25,9,Color.LightSteelBlue);version.BackColor=navy;version.Parent=rail;
  heading=TextAt("",257,33,500,49,21,navy,true);
  description=TextAt("",260,91,478,76,11,muted);
  caption=TextAt("",260,177,478,25,10,navy,true);
  field=Put(new TextBox{Font=Face(13),BorderStyle=BorderStyle.FixedSingle,MaxLength=120},260,207,474,36);
  bar=Put(new ProgressBar{Maximum=100,Style=ProgressBarStyle.Continuous},260,220,474,13);
  info=TextAt("",260,255,480,66,10,muted);
  online=Put(new LinkLabel{Text="Apri Aziende e licenze",LinkColor=teal,ActiveLinkColor=navy,Font=Face(10,true)},260,319,475,26);
  online.LinkClicked+=delegate{Browse(Engine.Site);};
  notice=TextAt("",260,347,480,60,9,Color.FromArgb(155,55,34));
  Put(new Panel{BackColor=Color.FromArgb(221,230,236)},222,411,558,1);
  cancel=Put(new Button{Text="Esci",FlatStyle=FlatStyle.Flat,ForeColor=muted,BackColor=Color.White,Cursor=Cursors.Hand},256,429,95,39);
  cancel.FlatAppearance.BorderSize=0;cancel.Click+=delegate{Close();};
  next=Put(new Button{BackColor=teal,ForeColor=Color.White,FlatStyle=FlatStyle.Flat,Font=Face(10,true),Cursor=Cursors.Hand},514,428,220,41);
  next.FlatAppearance.BorderSize=0;next.Click+=async delegate{await Go();};
  AcceptButton=next;CancelButton=cancel;
  FormClosing+=(s,e)=>{if(working)e.Cancel=true;};
  engine.Report=(value,msg)=>{if(!IsDisposed)BeginInvoke((Action)delegate{bar.Value=value;caption.Text=msg;});};
  Page(engine.Registered?3:engine.Ready?2:0);
  Shown+=async delegate{if(open&&engine.Registered)await Go();else field.Focus();};

 }
 void Browse(string url){
  try{Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}
  catch{MessageBox.Show("Apri nel browser "+url);}
 }
 void Page(int n){
  step=n;notice.Text="";field.Visible=n==0||n==2;bar.Visible=n==1;
  online.Visible=n>=2;field.ReadOnly=false;field.UseSystemPasswordChar=n==2;
  for(int i=0;i<3;i++){
   steps[i].BackColor=i==Math.Min(2,n)?Color.FromArgb(29,70,94):navy;
   steps[i].ForeColor=i<n?Color.FromArgb(115,222,196):Color.White;
  }
  if(n==0){
   heading.Text="Configura l’azienda";
   description.Text="Verranno installati l’applicazione e un database PostgreSQL privato per questo account Windows.";
   caption.Text="Ragione sociale (come su Vercel se esistente)";field.Text=company;field.ReadOnly=engine.P!=null;
   info.Text="Occorrono Internet e 1,8 GB di spazio libero. I database già presenti restano invariati. Nessun agente assegnato alla creazione.";
   next.Text=engine.P==null?"Installa":"Riprendi installazione";
  }else if(n==1){
   heading.Text="Installazione in corso";description.Text=company;caption.Text="Preparazione…";
   info.Text="Il download di Node.js e PostgreSQL può richiedere alcuni minuti. Lascia aperta la finestra.";
   next.Text="Installazione…";
  }else if(n==2){
   heading.Text="Registra il computer";
   description.Text=company+"   ·   "+Environment.MachineName;
   caption.Text="Codice monouso di registrazione";field.Clear();field.MaxLength=48;
   info.Text="Su Vercel scegli nuova azienda o seleziona quella esistente e genera il codice. È valido per 30 minuti. Il sito riceverà il nome dell’azienda e del PC.";
   next.Text="Registra azienda";
  }else{
   heading.Text="Installazione registrata";
   description.Text=company+"   ·   "+Environment.MachineName;caption.Text="Il database locale è pronto.";
   info.Text="Al primo avvio autorizza il PC in Aziende e licenze entro 15 minuti. Poi scegli Controlla autorizzazione nell’app locale.";
   next.Text="Apri Agentic Tailor";
  }
 }
 async Task Go(){
  if(working)return;
  int action=step;string value=field.Text.Trim();
  if(action==0&&value.Length==0){notice.Text="Inserisci il nome dell'azienda.";field.Focus();return;}
  working=true;next.Enabled=cancel.Enabled=field.Enabled=false;notice.Text="";
  bool close=false;
  try{
   if(action==0){
    company=value;Page(1);await Task.Run(()=>engine.Prepare(company));Page(2);
   }else if(action==2){
    field.Clear();next.Text="Verifica in corso…";
    await Task.Run(()=>engine.Register(value));Page(3);
    engine.Shortcut();
   }else{
    next.Text="Avvio…";
    await Task.Run(()=>engine.Start());Browse(engine.Address);close=true;
   }
  }catch(Exception ex){
   Page(engine.Registered?3:engine.Ready?2:0);
   notice.Text=ex.Message.Length>166?ex.Message.Substring(0,163)+"…":ex.Message;
   MessageBox.Show(this,ex.Message,"Agentic Tailor",MessageBoxButtons.OK,MessageBoxIcon.Warning);
  }finally{working=false;next.Enabled=cancel.Enabled=field.Enabled=true;if(field.Visible)field.Focus();}
  if(close)Close();
 }
 [STAThread] public static void Main(string[] args){
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  using(var guard=new Mutex(false,@"Local\AgenticTailorCompanySetup019")){
   try{
    if(!guard.WaitOne(0)){MessageBox.Show("Installazione già aperta.");return;}
    string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AgenticTailor","Azienda");
    var engine=new Engine(root);Application.Run(new Setup(engine,args.Length==1&&args[0]=="--open"));
   }catch(Exception ex){MessageBox.Show(ex.Message,"Agentic Tailor",MessageBoxButtons.OK,MessageBoxIcon.Error);}
  }
 }
}
}
