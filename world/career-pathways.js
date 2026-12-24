export const CAREER_PATHWAY_VERSION = "suraya-career-pathways-v1";

const paths = [
  {id:"city-systems",title:"مدیریت و خدمات شهری",icon:"🏙️",summary:"زیرساخت‌های ضروری و ادارهٔ پایدار شهر.",skills:[
    ["systems-thinking","تفکر سیستمی","شناخت ارتباط خدمات شهری و وابستگی زیرساخت‌ها.",1,0],
    ["public-safety","ایمنی عمومی","تشخیص خطر، گزارش ایمن و اصول واکنش اضطراری.",2,100],
    ["resource-planning","برنامه‌ریزی منابع","مدیریت تقاضا، ظرفیت و توزیع منصفانهٔ منابع.",4,450],
    ["urban-operations","عملیات شهری","هماهنگی خدمات و پایش عملکرد زیرساخت‌ها.",6,1000]
  ]},
  {id:"engineering",title:"مهندسی و ساخت‌وساز",icon:"🏗️",summary:"از نقشه‌خوانی و مصالح تا طراحی و اجرای کارگاه.",skills:[
    ["math-foundations","ریاضی کاربردی","اندازه‌گیری، نسبت‌ها، هندسه و محاسبهٔ مصالح.",1,0],
    ["technical-drawing","نقشه‌خوانی و ترسیم","خواندن نقشه، مقیاس، علائم و اندازه‌گذاری.",2,100],
    ["materials-and-structures","مصالح و سازه","شناخت مصالح، بار، پایداری و اصول سازه.",4,450],
    ["site-safety","ایمنی کارگاه","ارزیابی ریسک، تجهیزات حفاظت و نظم کارگاه.",6,1000]
  ]},
  {id:"energy-industry",title:"انرژی و صنعت",icon:"⚡",summary:"تولید، انرژی پاک، نگهداری و کنترل فرایند.",skills:[
    ["energy-basics","مبانی انرژی","انواع انرژی، توان، بازده و مصرف مسئولانه.",1,0],
    ["electrical-safety","ایمنی برق","مفاهیم پایه و پیشگیری از خطرات الکتریکی.",2,100],
    ["renewable-systems","سامانه‌های تجدیدپذیر","آشنایی با خورشیدی، بادی و ذخیره‌سازی.",4,450],
    ["industrial-maintenance","نگهداری صنعتی","پایش وضعیت و نگهداری پیشگیرانهٔ تجهیزات.",6,1000]
  ]},
  {id:"agriculture",title:"کشاورزی و دامپروری",icon:"🌱",summary:"تولید پایدار غذا، آب و خاک و سلامت دام.",skills:[
    ["soil-and-water","آب و خاک","شناخت خاک، آبیاری و حفاظت از منابع آب.",1,0],
    ["plant-science","علوم گیاهی","چرخهٔ رشد، بذر، آفات و سلامت گیاه.",2,100],
    ["animal-welfare","رفاه و بهداشت دام","نیازهای پایه، زیست‌امنیتی و مراقبت مسئولانه.",4,450],
    ["farm-operations","مدیریت مزرعه","برنامه‌ریزی تولید، انبارداری و زنجیرهٔ غذا.",6,1000]
  ]},
  {id:"digital-tech",title:"فناوری و هوش مصنوعی",icon:"🧠",summary:"سواد دیجیتال، برنامه‌نویسی، داده و رباتیک.",skills:[
    ["digital-literacy","سواد دیجیتال و امنیت","حریم خصوصی، حساب امن و ارزیابی اطلاعات.",1,0],
    ["computational-thinking","تفکر محاسباتی","الگوریتم، تجزیهٔ مسئله و منطق.",2,100],
    ["programming-basics","مبانی برنامه‌نویسی","متغیر، شرط، حلقه، تابع و آزمون.",4,450],
    ["ai-and-robotics","هوش مصنوعی و رباتیک","داده، مدل‌ها، حسگرها و محدودیت‌های AI.",6,1000]
  ]},
  {id:"trade-services",title:"تجارت و خدمات",icon:"📦",summary:"سواد مالی، بازار، عملیات و کارآفرینی مسئولانه.",skills:[
    ["financial-literacy","سواد مالی","بودجه، هزینه، درآمد و تفاوت دارایی و بدهی.",1,0],
    ["customer-needs","شناخت نیاز مشتری","تحقیق بازار، گفت‌وگو و طراحی خدمت.",2,100],
    ["operations-and-quality","عملیات و کیفیت","فرایند، موجودی، کیفیت و رضایت مشتری.",4,450],
    ["business-planning","طرح کسب‌وکار","مدل درآمد، ریسک، مجوزها و برنامهٔ عملیاتی.",6,1000]
  ]}
].map(([id,title,icon,summary,skills])=>({id,title,icon,summary,skills}));

export function listCareerPathways({interests=[],level=1,totalXp=0}={}) {
  const selected=new Set(Array.isArray(interests)?interests:[]);
  const safeLevel=Number.isInteger(level)&&level>0?level:1;
  const safeXp=Number.isInteger(totalXp)&&totalXp>=0?totalXp:0;
  return {
    version:CAREER_PATHWAY_VERSION,
    maxSelected:3,
    paths:paths.map(path=>({
      id:path.id,title:path.title,icon:path.icon,summary:path.summary,selected:selected.has(path.id),
      skills:path.skills.map(([id,title,description,minLevel,minXp],index)=>({
        id,title,description,order:index+1,minLevel,minXp,
        status:safeLevel>=minLevel&&safeXp>=minXp?"available":"locked",
        completed:false
      }))
    }))
  };
}
