package app.scenapse.android;
import java.util.*;
public class KnockTest {
  static Random r=new Random(1);
  static int run(String name, double[] sig){
    List<String> lines=new ArrayList<>();
    Knock k=new Knock((ms,ev,pk,d,g,dec)->lines.add(Knock.fmt(ms,ev,pk,d,g,dec,null)));
    int hits=0; for(int i=0;i<sig.length;i++){ if(k.feed(i*10L, Math.abs(sig[i]+r.nextGaussian()*0.1))) hits++; }
    System.out.println(name+": hits="+hits+"  "+lines);
    return hits;
  }
  static double[] base(int n){return new double[n];}
  static void tap(double[] s,int ms,double pk){int i=ms/10; s[i]+=pk; s[i+1]+=pk*0.6; s[i+2]-=pk*0.3; s[i+3]+=pk*0.15;}
  public static void main(String[] a){
    double[] s=base(500); tap(s,2000,6); tap(s,2300,5); int h1=run("double tap",s);
    s=base(500); tap(s,2000,6); int h2=run("single tap",s);
    s=base(500); for(int t=1500;t<1900;t+=10) s[t/10]+=4*Math.sin((t-1500)/400.0*Math.PI); int h3=run("sit down",s);
    s=base(800); for(int t=1000;t<7000;t+=500) tap(s,t,5); int h4=run("walking",s); s=base(800); for(int t=1000;t<7000;t+=600) tap(s,t,5); h4+=run("walking slow",s); s=base(800); for(int t=1000;t<7000;t+=420) tap(s,t,5); h4+=run("walking fast",s);
    s=base(500); tap(s,300,6); tap(s,600,5); int h5=run("unsettled (too early)",s);
    s=base(500); tap(s,2000,6); tap(s,2100,5); int h6=run("too close",s);
    s=base(500); tap(s,2000,6); tap(s,2900,5); int h7=run("too far",s);
    s=base(500); tap(s,2000,6); tap(s,2300,5); tap(s,2600,5); int h8=run("triple",s);
    s=base(700); for(int t=1000;t<1400;t+=10) s[t/10]+=3.5*Math.sin((t-1000)/400.0*Math.PI); tap(s,3000,6); tap(s,3350,5); int h9=run("sit then double",s);
    s=base(500); tap(s,2000,3); tap(s,2250,3); int h10=run("soft double",s);
    boolean ok=h1==1&&h2==0&&h3==0&&h4==0&&h5==0&&h6==0&&h7==0&&h8==0&&h9==1&&h10==1;
    System.out.println(ok?"ALL PASS":"FAIL");
  }
}
