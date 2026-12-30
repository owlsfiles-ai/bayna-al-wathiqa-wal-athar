#!/usr/bin/env python3
"""Generate historical maps for Bayna al-Wathiqa wal-Athar from Natural Earth
(public domain) coastlines/rivers. Historical regions are approximate,
hatched and labelled as such; every map carries source, era, confidence,
graticule, north arrow, scale bar and a text/table alternative in meta."""
import json, math, os, html

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "maps")
os.makedirs(OUT, exist_ok=True)

def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)

NE50 = load("ne50_countries.geojson")
RIVERS = load("ne50_rivers.geojson")
NE110 = load("ne_countries.geojson")
COAST50 = load("ne50_coastline.geojson")
COAST110 = load("ne110_coastline.geojson")

INK="#1d2a33"; PAPER="#f7f2e7"; SEA="#dce8e6"; LAND="#efe6d2"; COAST="#8a7a5c"
LAPIS="#1f4e79"; CLAY="#a0522d"; OLIVE="#5c6b3c"; GOLD="#b8860b"; RUST="#8c3b2e"

def rings(geom):
    t=geom.get("type"); c=geom.get("coordinates") or []
    if t=="Polygon":
        for r in c: yield r
    elif t=="MultiPolygon":
        for poly in c:
            for r in poly: yield r

def lines(geom):
    t=geom.get("type"); c=geom.get("coordinates") or []
    if t=="LineString": yield c
    elif t=="MultiLineString":
        for l in c: yield l

class Proj:
    def __init__(self,bbox,w=1100,h=760,pad=46,top=118,bottom=86):
        self.lon0,self.lat0,self.lon1,self.lat1=bbox
        self.w,self.h,self.pad,self.top,self.bottom=w,h,pad,top,bottom
        self.latc=(self.lat0+self.lat1)/2
        self.kx=math.cos(math.radians(self.latc))
        sx=(w-2*pad)/((self.lon1-self.lon0)*self.kx)
        sy=(h-top-bottom)/(self.lat1-self.lat0)
        self.s=min(sx,sy)
        self.ox=pad+((w-2*pad)-(self.lon1-self.lon0)*self.kx*self.s)/2
        self.oy=top+((h-top-bottom)-(self.lat1-self.lat0)*self.s)/2
    def xy(self,lon,lat):
        return (self.ox+(lon-self.lon0)*self.kx*self.s,
                self.oy+(self.lat1-lat)*self.s)
    def path(self,coords,close=False):
        pts=[]; last=None
        for lon,lat in coords:
            x,y=self.xy(lon,lat)
            if last and abs(x-last[0])<1.8 and abs(y-last[1])<1.8: continue
            last=(x,y); pts.append(f"{x:.1f},{y:.1f}")
        if not pts: return ""
        return "M"+" L".join(pts)+(" Z" if close else "")

def esc(s): return html.escape(str(s),quote=True)

def base(m):
    p=Proj(m["bbox"],h=m.get("h",760))
    W,H=p.w,p.h
    s=[]
    s.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" '
             f'role="img" aria-labelledby="t d" font-family="\'Noto Naskh Arabic\',Amiri,serif">')
    s.append(f'<title id="t">{esc(m["title"])}</title><desc id="d">{esc(m["desc"])}</desc>')
    s.append(f'''<defs>
<pattern id="hatch" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
<rect width="7" height="7" fill="{CLAY}" fill-opacity="0.10"/>
<line x1="0" y1="0" x2="0" y2="7" stroke="{CLAY}" stroke-opacity="0.45" stroke-width="1.6"/></pattern>
<pattern id="hatch2" width="7" height="7" patternTransform="rotate(-45)" patternUnits="userSpaceOnUse">
<rect width="7" height="7" fill="{LAPIS}" fill-opacity="0.10"/>
<line x1="0" y1="0" x2="0" y2="7" stroke="{LAPIS}" stroke-opacity="0.45" stroke-width="1.6"/></pattern>
<clipPath id="clip"><rect x="{p.pad}" y="{p.top}" width="{W-2*p.pad}" height="{H-p.top-p.bottom}" rx="10"/></clipPath>
</defs>''')
    s.append(f'<rect width="{W}" height="{H}" fill="{PAPER}"/>')
    s.append(f'<rect x="10" y="10" width="{W-20}" height="{H-20}" fill="none" stroke="{COAST}" stroke-width="1.4"/>')
    s.append(f'<rect x="16" y="16" width="{W-32}" height="{H-32}" fill="none" stroke="{COAST}" stroke-opacity=".45"/>')
    # title block (RTL text anchored end = right side)
    s.append(f'<text x="{W-46}" y="52" text-anchor="end" font-size="27" font-weight="bold" fill="{INK}">{esc(m["title"])}</text>')
    s.append(f'<text x="{W-46}" y="82" text-anchor="end" font-size="16.5" fill="{CLAY}">{esc(m["era"])}</text>')
    s.append(f'<text x="46" y="52" font-size="13" fill="{INK}" opacity=".75">بين الوثيقة والأثر</text>')
    s.append(f'<g clip-path="url(#clip)">')
    s.append(f'<rect x="{p.pad}" y="{p.top}" width="{W-2*p.pad}" height="{H-p.top-p.bottom}" fill="{SEA}"/>')
    data = NE110
    for feat in data["features"]:
        for r in rings(feat["geometry"]):
            # cheap bbox reject
            lons=[c[0] for c in r]; lats=[c[1] for c in r]
            if max(lons)<p.lon0 or min(lons)>p.lon1 or max(lats)<p.lat0 or min(lats)>p.lat1: continue
            s.append(f'<path d="{p.path(r,True)}" fill="{LAND}" stroke="none"/>')
    coast = COAST110 if m.get("world") else COAST50
    for feat in coast["features"]:
        for l in lines(feat["geometry"]):
            lons=[c[0] for c in l]; lats=[c[1] for c in l]
            if max(lons)<p.lon0 or min(lons)>p.lon1 or max(lats)<p.lat0 or min(lats)>p.lat1: continue
            s.append(f'<path d="{p.path(l)}" fill="none" stroke="{COAST}" stroke-width="1.1"/>')
    if not m.get("world"):
        for feat in RIVERS["features"]:
            if (feat["properties"].get("scalerank") or 9)>4: continue
            for l in lines(feat["geometry"]):
                lons=[c[0] for c in l]; lats=[c[1] for c in l]
                if max(lons)<p.lon0 or min(lons)>p.lon1 or max(lats)<p.lat0 or min(lats)>p.lat1: continue
                s.append(f'<path d="{p.path(l)}" fill="none" stroke="{LAPIS}" stroke-opacity=".45" stroke-width="1.1"/>')
    # graticule
    step=m.get("grat",5)
    lon=math.ceil(p.lon0/step)*step
    while lon<=p.lon1:
        x,_=p.xy(lon,p.lat0)
        s.append(f'<line x1="{x:.1f}" y1="{p.top}" x2="{x:.1f}" y2="{H-p.bottom}" stroke="{INK}" stroke-opacity=".10"/>')
        s.append(f'<text x="{x:.1f}" y="{H-p.bottom+18}" text-anchor="middle" font-size="11" fill="{INK}" opacity=".65">{lon:g}°</text>')
        lon+=step
    lat=math.ceil(p.lat0/step)*step
    while lat<=p.lat1:
        _,y=p.xy(p.lon0,lat)
        s.append(f'<line x1="{p.pad}" y1="{y:.1f}" x2="{W-p.pad}" y2="{y:.1f}" stroke="{INK}" stroke-opacity=".10"/>')
        s.append(f'<text x="{p.pad-6}" y="{y+4:.1f}" text-anchor="end" font-size="11" fill="{INK}" opacity=".65">{lat:g}°</text>')
        lat+=step
    # regions (approximate, hatched)
    for i,reg in enumerate(m.get("regions",[])):
        fill="url(#hatch)" if i%2==0 else "url(#hatch2)"
        stroke=CLAY if i%2==0 else LAPIS
        s.append(f'<path d="{p.path(reg["poly"],True)}" fill="{fill}" stroke="{stroke}" stroke-width="1.8" stroke-dasharray="7 4"/>')
        if reg.get("label_at"):
            x,y=p.xy(*reg["label_at"])
            s.append(f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle" font-size="16" font-weight="bold" fill="{stroke}">{esc(reg["name"])}</text>')
    # routes
    for rt in m.get("routes",[]):
        s.append(f'<path d="{p.path(rt["pts"])}" fill="none" stroke="{RUST}" stroke-width="2.4" stroke-dasharray="2 6" stroke-linecap="round"/>')
        if rt.get("label_at"):
            x,y=p.xy(*rt["label_at"])
            s.append(f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="middle" font-size="13.5" fill="{RUST}" font-style="italic">{esc(rt["name"])}</text>')
    # bubbles (world programmes)
    for b in m.get("bubbles",[]):
        x,y=p.xy(b["lon"],b["lat"]); r=4+3.2*math.sqrt(b["n"])
        s.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{LAPIS}" fill-opacity=".55" stroke="{LAPIS}"><title>{esc(b["name"])}: {b["n"]}</title></circle>')
    # points
    for pt in m.get("points",[]):
        x,y=p.xy(pt["lon"],pt["lat"])
        star=pt.get("star")
        if star:
            s.append(f'<path d="M{x:.1f},{y-8:.1f} L{x+2.4:.1f},{y-2.4:.1f} L{x+8:.1f},{y:.1f} L{x+2.4:.1f},{y+2.4:.1f} L{x:.1f},{y+8:.1f} L{x-2.4:.1f},{y+2.4:.1f} L{x-8:.1f},{y:.1f} L{x-2.4:.1f},{y-2.4:.1f} Z" fill="{GOLD}" stroke="{INK}" stroke-width=".8"><title>{esc(pt["name"])}</title></path>')
        else:
            s.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.2" fill="{PAPER}" stroke="{INK}" stroke-width="1.8"><title>{esc(pt["name"])}</title></circle>')
        dx,dy=pt.get("off",(8,-6)); anchor=pt.get("anchor","start")
        # RTL: default label to the left of point reads naturally
        if "off" not in pt: dx,anchor=-8,"end"
        s.append(f'<text x="{x+dx:.1f}" y="{y+dy:.1f}" text-anchor="{anchor}" font-size="14.5" fill="{INK}" '
                 f'style="paint-order:stroke" stroke="{PAPER}" stroke-width="3">{esc(pt["name"])}</text>')
    s.append('</g>')
    s.append(f'<rect x="{p.pad}" y="{p.top}" width="{W-2*p.pad}" height="{H-p.top-p.bottom}" fill="none" stroke="{COAST}" rx="10"/>')
    # north arrow
    nx,ny=W-74,p.top+44
    s.append(f'<g stroke="{INK}" fill="{INK}"><path d="M{nx},{ny-26} L{nx+7},{ny+8} L{nx},{ny+2} L{nx-7},{ny+8} Z"/>'
             f'<text x="{nx}" y="{ny+26}" text-anchor="middle" font-size="14" stroke="none">شمال</text></g>')
    # scale bar: km per degree lon at latc = 111.32*cos
    km_deg=111.32*p.kx
    target_km=m.get("scale_km",200)
    bar_px=target_km/km_deg*p.kx*p.s
    bx,by=p.pad+14,H-p.bottom-16
    s.append(f'<g font-size="11.5" fill="{INK}"><rect x="{bx}" y="{by-7}" width="{bar_px/2:.1f}" height="7" fill="{INK}"/>'
             f'<rect x="{bx+bar_px/2:.1f}" y="{by-7}" width="{bar_px/2:.1f}" height="7" fill="none" stroke="{INK}"/>'
             f'<text x="{bx}" y="{by+14}">0</text><text x="{bx+bar_px:.1f}" y="{by+14}" text-anchor="end">{target_km} كم</text></g>')
    # footer: source + confidence
    s.append(f'<text x="{W-46}" y="{H-44}" text-anchor="end" font-size="13" fill="{INK}" opacity=".85">{esc(m["source"])}</text>')
    s.append(f'<text x="{W-46}" y="{H-22}" text-anchor="end" font-size="12.5" fill="{CLAY}">{esc(m["confidence"])}</text>')
    s.append('</svg>')
    return "\n".join(s)

def P(name,lon,lat,**kw): d={"name":name,"lon":lon,"lat":lat}; d.update(kw); return d

MAPS=[
 dict(id="ancient-north-africa",bbox=(-11,26,34,40),grat=5,scale_km=300,
  title="شمال إفريقيا القديم: قرطاج والممالك الأمازيغية",
  era="من تأسيس قرطاج (814 ق.م تقليديًا) إلى ضم موريطانيا (40م)",
  desc="خريطة شمال إفريقيا القديم: قرطاج وأوتيكا وهيبو وقيرطا وإيول وتنجيس وليكسوس ووليلي وقورينا والإسكندرية، مع نطاقين تقريبيين لنوميديا وموريطانيا.",
  source="الساحل والأنهار: Natural Earth (ملك عام). المواضع بإحداثياتها الحديثة المقابلة؛ النطاقان تقريبيان من بوليبيوس وسالوستيوس وسترابون.",
  confidence="الحدود الملكية مهشّرة وتقريبية — لا تُقرأ حدودًا مساحية. تاريخ تأسيس قرطاج تقليدي مختلف فيه.",
  regions=[dict(name="نوميديا (تقريبي)",label_at=(7.5,34.6),poly=[(3.5,36.8),(8.5,37.0),(10.2,36.6),(9.5,34.5),(7.0,33.8),(4.0,34.6),(3.2,35.8)]),
           dict(name="موريطانيا (تقريبي)",label_at=(-4.6,33.4),poly=[(-9.8,31.2),(-6.2,35.0),(-2.2,35.1),(0.5,35.7),(2.2,36.6),(1.0,34.4),(-2.5,32.6),(-6.5,30.6),(-9.6,30.4)])],
  points=[P("قرطاج",10.32,36.85,star=True,off=(10,4),anchor="start"),P("أوتيكا",10.06,37.06,off=(-8,-10)),P("هيبو ريجيوس (عنابة)",7.77,36.88,off=(-8,-12)),
          P("قيرطا (قسنطينة)",6.61,36.36,off=(-8,16)),P("إيول (شرشال)",2.19,36.61),P("تنجيس (طنجة)",-5.81,35.78),
          P("ليكسوس",-6.15,35.20),P("وليلي",-5.55,34.07),P("قورينا (شحات)",21.86,32.82),
          P("الإسكندرية",29.92,31.20),P("لبدة الكبرى",14.29,32.64,off=(10,-6),anchor="start"),P("صبراتة",12.48,32.80),
          P("قادس",-6.29,36.53),P("مالقة",-4.42,36.72)]),
 dict(id="islamic-west-emirates",bbox=(-11,27,13,44),grat=5,scale_km=200,
  title="الغرب الإسلامي في عصر الإمارات المستقلة",
  era="من ثورة ميسرة 122هـ/740م إلى قيام الفاطميين 297هـ/909م",
  desc="خريطة الغرب الإسلامي: فاس وسجلماسة وتيهرت وتلمسان وقرطبة والقيروان والجزائر وسبتة وأغمات ونكور، مع نطاقات تقريبية للأدارسة والرستميين وبني مدرار والأغالبة.",
  source="الساحل والأنهار: Natural Earth (ملك عام). النطاقات من ابن عذاري «البيان المغرب» والبكري «المسالك والممالك» — تقريبية.",
  confidence="حدود الإمارات مهشّرة وتقريبية وتتغير داخل الفترة؛ الخريطة لقطة تركيبية لا سنة واحدة.",
  regions=[dict(name="الأدارسة (تقريبي)",label_at=(-6.4,33.2),poly=[(-9.7,30.8),(-6.0,35.0),(-2.6,35.0),(-3.4,32.8),(-5.6,31.2),(-8.6,30.2)]),
           dict(name="بنو مدرار (تقريبي)",label_at=(-4.3,30.2),poly=[(-6.6,31.6),(-3.2,31.9),(-2.6,29.8),(-5.4,28.9),(-6.8,30.2)]),
           dict(name="الرستميون (تقريبي)",label_at=(1.6,33.6),poly=[(-1.8,35.2),(4.6,36.6),(6.6,35.2),(4.4,32.2),(0.2,32.4),(-1.6,33.8)]),
           dict(name="الأغالبة (تقريبي)",label_at=(9.6,34.4),poly=[(6.8,36.9),(11.2,37.2),(11.0,33.6),(8.6,32.9),(6.9,34.6)])],
  points=[P("فاس",-5.0,34.03,star=True),P("سجلماسة",-4.28,31.28),P("تيهرت",1.32,35.37),P("تلمسان",-1.31,34.88),
          P("قرطبة",-4.77,37.88,star=True),P("القيروان",10.10,35.68,star=True),P("الجزائر",3.06,36.75),
          P("سبتة",-5.35,35.89),P("أغمات",-7.81,31.42),P("نكور",-3.93,35.25),P("تونس",10.18,36.80),P("بجاية",5.08,36.75)]),
 dict(id="saadian-morocco",bbox=(-12,12,4,37),grat=5,scale_km=300,
  title="المغرب السعدي وحملة السودان",
  era="من تحرير أكادير 948هـ/1541م ووادي المخازن 986هـ/1578م إلى حملة السودان 999هـ/1591م",
  desc="خريطة المغرب السعدي ومسلك حملة السودان: أكادير ومراكش وفاس والعرائش وتغازى وتاودني وتمبكتو وغاو وجني، وطريق القوافل عبر الصحراء.",
  source="الساحل والأنهار: Natural Earth (ملك عام). المسلك من الفشتالي «مناهل الصفا» والإفراني «نزهة الحادي» — خط المسير تقريبي.",
  confidence="خط الحملة مسار تقريبي بين محطات موثقة، لا تتبع يومي. حدود الدولة غير مرسومة لاختلافها داخل الفترة.",
  routes=[dict(name="مسلك حملة السودان 1590–1591م (تقريبي)",label_at=(-8.2,24.8),
               pts=[(-7.99,31.63),(-6.9,29.4),(-5.6,26.2),(-5.0,23.43),(-3.98,22.68),(-3.4,19.5),(-3.01,16.77),(-1.6,16.4),(-0.04,16.27)])],
  points=[P("أكادير",-9.60,30.42),P("مراكش",-7.99,31.63,star=True),P("فاس",-5.0,34.03),P("العرائش (وادي المخازن قربها)",-6.15,35.19),
          P("تغازى",-5.0,23.43),P("تاودني",-3.98,22.68),P("تمبكتو",-3.01,16.77,star=True),P("غاو",-0.04,16.27),
          P("جني",-4.55,13.91),P("أوداغست",-10.41,17.42),P("ولاتة",-7.02,17.30)]),
 dict(id="morocco-19c-pressures",bbox=(-11,27,6,38),grat=5,scale_km=200,
  title="الضغوط الاستعمارية على المغرب في القرن التاسع عشر",
  era="من احتلال الجزائر 1830م وإيسلي 1844م وحرب تطوان 1860م إلى الحماية 1912م",
  desc="خريطة المغرب في القرن التاسع عشر: الجزائر ووجدة وإيسلي وتطوان وطنجة والصويرة والدار البيضاء وفاس وأكادير.",
  source="الساحل والأنهار: Natural Earth (ملك عام). الأحداث من الناصري «الاستقصا» والمنوني — مواضع تقريبية للمعارك.",
  confidence="موضع إيسلي تقريبي قرب وجدة. لا حدود سياسية مرسومة؛ التركيز على مواضع الضغط والتدخل.",
  points=[P("الجزائر (1830م)",3.06,36.75),P("إيسلي قرب وجدة (1844م)",-1.91,34.68),P("تطوان (1860م)",-5.37,35.57),
          P("طنجة",-5.81,35.78),P("الصويرة",-9.77,31.51),P("الدار البيضاء",-7.59,33.59),P("فاس",-5.0,34.03,star=True),
          P("أكادير",-9.60,30.42),P("الرباط",-6.84,34.02),P("مكناس",-5.55,33.89),P("مراكش",-7.99,31.63)]),
 dict(id="morocco-resistance-1912-1956",bbox=(-11,27,0,37),grat=5,scale_km=200,
  title="تقسيم الحماية وبؤر المقاومة والحركة الوطنية",
  era="1912–1956م: المنطقتان الفرنسية والإسبانية وطنجة الدولية، والمقاومة المسلحة والحركة الوطنية",
  desc="خريطة المغرب 1912-1956: نطاقان تقريبيان للحمايتين الفرنسية والإسبانية، والريف وأنوال والأطلس المتوسط والدار البيضاء وفاس ومراكش وتطوان وأكادير.",
  source="الساحل والأنهار: Natural Earth (ملك عام). التقسيم تركيبي تقريبي من معاهدة فاس 1912 واتفاقيات لاحقة.",
  confidence="خط التقسيم مهشّر وتقريبي ولم يكن ثابتًا؛ طنجة الدولية نقطة لا نطاق لصغرها في هذا المقياس.",
  regions=[dict(name="الحماية الإسبانية (تقريبي)",label_at=(-5.2,34.9),poly=[(-6.3,35.9),(-2.2,35.1),(-1.9,34.6),(-4.6,34.2),(-6.2,34.9)]),
           dict(name="الحماية الفرنسية (تقريبي)",label_at=(-6.8,31.8),poly=[(-6.2,34.9),(-4.6,34.2),(-1.9,34.6),(-1.2,32.4),(-3.2,29.4),(-8.9,28.2),(-9.8,30.4),(-8.8,32.6)])],
  points=[P("أنوال والريف (1921م)",-3.93,35.16),P("الأطلس المتوسط (خنيفرة)",-5.67,32.94),P("الدار البيضاء",-7.59,33.59),
          P("فاس",-5.0,34.03,star=True),P("مراكش",-7.99,31.63),P("تطوان",-5.37,35.57),P("طنجة الدولية",-5.81,35.78),
          P("أكادير",-9.60,30.42),P("الرباط",-6.84,34.02)]),
 dict(id="trans-saharan-routes",bbox=(-12,8,16,37),grat=5,scale_km=300,
  title="مسالك القوافل عبر الصحراء الكبرى",
  era="من العصر الوسيط إلى القرن التاسع عشر: سجلماسة وطرابلس والقاهرة إلى تمبكتو وكانو",
  desc="خريطة مسالك القوافل الصحراوية: سجلماسة وتغازى وتمبكتو وولاتة وأوداغست وطرابلس وغدامس وغات وأغاديز وكانو وكوكاوا والقاهرة.",
  source="الساحل والأنهار: Natural Earth (ملك عام). المحطات من البكري وابن بطوطة والحسن الوزان — الخطوط مسالك تقريبية.",
  confidence="المسالك شبكات متغيرة لا طرق مرسومة؛ الخطوط وصل تقريبي بين محطات موثقة.",
  routes=[dict(name="سجلماسة – تمبكتو",label_at=(-6.8,24.5),pts=[(-4.28,31.28),(-5.0,26.5),(-5.0,23.43),(-3.98,22.68),(-3.01,16.77)]),
          dict(name="طرابلس – كانو",label_at=(10.6,22.5),pts=[(13.19,32.90),(9.50,30.13),(10.18,24.96),(7.99,16.97),(8.52,12.00)]),
          dict(name="تمبكتو – كانو – كوكاوا",label_at=(3.4,13.4),pts=[(-3.01,16.77),(-0.04,16.27),(4.0,14.5),(8.52,12.00),(13.55,12.92)])],
  points=[P("سجلماسة",-4.28,31.28,star=True),P("تغازى",-5.0,23.43),P("تمبكتو",-3.01,16.77,star=True),P("ولاتة",-7.02,17.30),
          P("أوداغست",-10.41,17.42),P("طرابلس",13.19,32.90),P("غدامس",9.50,30.13),P("غات",10.18,24.96),
          P("أغاديز",7.99,16.97),P("كانو",8.52,12.00),P("كوكاوا",13.55,12.92),P("القاهرة",31.24,30.04) if False else P("غاو",-0.04,16.27)]),
 dict(id="historical-teaching-centres",bbox=(-80,15,145,62),grat=20,scale_km=2000,world=True,h=700,
  title="مراكز تاريخ تدريس التاريخ في المنصة",
  era="من هارفارد 1642م والقرويين والأزهر إلى الجامعة الإمبراطورية اليابانية 1887م وإصلاحات القرن العشرين",
  desc="خريطة عالمية لمراكز تاريخ تدريس التاريخ: فاس والقاهرة والرباط وباريس وإسطنبول وموسكو وطوكيو وهارفارد.",
  source="الساحل: Natural Earth 110m (ملك عام). المواضع إحداثيات المدن الحديثة؛ التفاصيل والتواريخ في قسم تاريخ تدريس التاريخ.",
  confidence="خريطة مواضع لا حدود؛ التواريخ المختلف فيها (كإدخال التاريخ والجغرافية إلى القرويين) موسومة في النص «يحتاج تحققًا».",
  points=[P("القرويين — فاس",-5.0,34.03,star=True),P("الأزهر والجامعة المصرية — القاهرة",31.24,30.04,star=True),
          P("معهد الدراسات العليا — الرباط",-6.84,34.02),P("السوربون — باريس",2.35,48.86),
          P("دار الفنون — إسطنبول",28.98,41.01),P("الجامعات الروسية — موسكو",37.62,55.76),
          P("الجامعة الإمبراطورية — طوكيو",139.77,35.68),P("هارفارد",-71.12,42.38,star=True)]),
]

# world programmes bubble map from bundle
try:
    bundle=json.load(open(os.path.join(HERE,"bundle.json"),encoding="utf-8"))
    import collections
    counts=collections.Counter()
    names={}
    for pr in bundle["programmes_index"]:
        counts[pr.get("country_code")]+=1; names[pr.get("country_code")]=pr.get("country_ar")
    cent={}
    for f in NE110["features"]:
        iso=f["properties"].get("ISO_A2"); 
        if iso and iso!="-99": cent[iso]=(f["properties"].get("LABEL_X"),f["properties"].get("LABEL_Y"))
    bubbles=[]
    for code,n in counts.items():
        if code and code.upper() in cent and cent[code.upper()][0] is not None:
            lon,lat=cent[code.upper()]; bubbles.append({"name":names.get(code) or code,"lon":lon,"lat":lat,"n":n})
    MAPS.append(dict(id="world-programmes",bbox=(-170,-58,180,84),grat=30,scale_km=3000,world=True,h=700,
      title="البرامج الجامعية في المنصة حول العالم",
      era=f"{len(bundle['programmes_index'])} برنامجًا في {len(counts)} دولة — حجم الدائرة بعدد البرامج الموثقة في المنصة",
      desc="خريطة عالمية فقاعية لعدد البرامج الجامعية الموثقة في المنصة بحسب الدولة.",
      source="الساحل ومراكز الدول: Natural Earth 110m (ملك عام). العدد من بيانات المنصة؛ غياب دولة يعني عدم التوثيق بعد لا عدم الوجود.",
      confidence="الدائرة عند مركز الدولة التقريبي لا موقع الجامعة؛ العدد مخزون موثق جزئيًا ويتوسع بالمسح.",
      bubbles=bubbles,points=[]))
except Exception as e:
    print("world map skipped",e)

meta=[]
for m in MAPS:
    svg=base(m)
    with open(os.path.join(OUT,m["id"]+".svg"),"w",encoding="utf-8") as f: f.write(svg)
    meta.append({k:m[k] for k in ("id","title","era","desc","source","confidence") if k in m} |
                {"file":f"./maps/{m['id']}.svg",
                 "places":[{"name":p["name"],"lon":p["lon"],"lat":p["lat"]} for p in m.get("points",[])],
                 "regions":[r["name"] for r in m.get("regions",[])],
                 "routes":[r["name"] for r in m.get("routes",[])]})
    print(m["id"],len(svg))
json.dump(meta,open(os.path.join(OUT,"maps-meta.json"),"w",encoding="utf-8"),ensure_ascii=False,indent=1)
print("maps",len(meta))
