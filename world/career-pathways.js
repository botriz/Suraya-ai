export const CAREER_PATHWAY_VERSION = "suraya-career-pathways-v1";

const paths = [
  {id:"city-systems",title:"مدیریت و خدمات شهری",icon:"🏙️",summary:"زیرساخت‌های ضروری و ادارهٔ پایدار شهر.",skills:[
    ["systems-thinking","تفکر سیستمی","شناخت ارتباط خدمات شهری و وابستگی زیرساخت‌ها.",1,0,"career-city-systems-thinking"],
    ["public-safety","ایمنی عمومی","تشخیص خطر، گزارش ایمن و اصول واکنش اضطراری.",2,100,"career-city-public-safety"],
    ["resource-planning","برنامه‌ریزی منابع","مدیریت تقاضا، ظرفیت و توزیع منصفانهٔ منابع.",4,450,"career-city-resource-planning"],
    ["urban-operations","عملیات شهری","هماهنگی خدمات و پایش عملکرد زیرساخت‌ها.",6,1000,"career-city-operations"],
  ]},
  {id:"engineering",title:"مهندسی و ساخت‌وساز",icon:"🏗️",summary:"از نقشه‌خوانی و مصالح تا طراحی و اجرای کارگاه.",skills:[
    ["math-foundations","ریاضی کاربردی","اندازه‌گیری، نسبت‌ها، هندسه و محاسبهٔ مصالح.",1,0,"career-engineering-math"],
    ["technical-drawing","نقشه‌خوانی و ترسیم","خواندن نقشه، مقیاس، علائم و اندازه‌گذاری.",2,100,"career-engineering-drawing"],
    ["materials-and-structures","مصالح و سازه","شناخت مصالح، بار، پایداری و اصول سازه.",4,450,"career-engineering-materials"],
    ["site-safety","ایمنی کارگاه","ارزیابی ریسک، تجهیزات حفاظت و نظم کارگاه.",6,1000,"career-engineering-safety"],
  ]},
  {id:"energy-industry",title:"انرژی و صنعت",icon:"⚡",summary:"تولید، انرژی پاک، نگهداری و کنترل فرایند.",skills:[
    ["energy-basics","مبانی انرژی","انواع انرژی، توان، بازده و مصرف مسئولانه.",1,0,"career-energy-basics"],
    ["electrical-safety","ایمنی برق","مفاهیم پایه و پیشگیری از خطرات الکتریکی.",2,100,"career-energy-electrical-safety"],
    ["renewable-systems","سامانه‌های تجدیدپذیر","آشنایی با خورشیدی، بادی و ذخیره‌سازی.",4,450,"career-energy-renewables"],
    ["industrial-maintenance","نگهداری صنعتی","پایش وضعیت و نگهداری پیشگیرانهٔ تجهیزات.",6,1000,"career-energy-maintenance"],
  ]},
  {id:"agriculture",title:"کشاورزی و دامپروری",icon:"🌱",summary:"تولید پایدار غذا، آب و خاک و سلامت دام.",skills:[
    ["soil-and-water","آب و خاک","شناخت خاک، آبیاری و حفاظت از منابع آب.",1,0,"career-agriculture-soil-water"],
    ["plant-science","علوم گیاهی","چرخهٔ رشد، بذر، آفات و سلامت گیاه.",2,100,"career-agriculture-plants"],
    ["animal-welfare","رفاه و بهداشت دام","نیازهای پایه، زیست‌امنیتی و مراقبت مسئولانه.",4,450,"career-agriculture-animal-care"],
    ["farm-operations","مدیریت مزرعه","برنامه‌ریزی تولید، انبارداری و زنجیرهٔ غذا.",6,1000,"career-agriculture-farm-ops"],
  ]},
  {id:"digital-tech",title:"فناوری و هوش مصنوعی",icon:"🧠",summary:"سواد دیجیتال، برنامه‌نویسی، داده و رباتیک.",skills:[
    ["digital-literacy","سواد دیجیتال و امنیت","حریم خصوصی، حساب امن و ارزیابی اطلاعات.",1,0,"career-digital-literacy"],
    ["computational-thinking","تفکر محاسباتی","الگوریتم، تجزیهٔ مسئله و منطق.",2,100,"career-digital-computational-thinking"],
    ["programming-basics","مبانی برنامه‌نویسی","متغیر، شرط، حلقه، تابع و آزمون.",4,450,"career-digital-programming"],
    ["ai-and-robotics","هوش مصنوعی و رباتیک","داده، مدل‌ها، حسگرها و محدودیت‌های AI.",6,1000,"career-digital-ai-robotics"],
  ]},
  {id:"trade-services",title:"تجارت و خدمات",icon:"📦",summary:"سواد مالی، بازار، عملیات و کارآفرینی مسئولانه.",skills:[
    ["financial-literacy","سواد مالی","بودجه، هزینه، درآمد و تفاوت دارایی و بدهی.",1,0,"career-trade-finance"],
    ["customer-needs","شناخت نیاز مشتری","تحقیق بازار، گفت‌وگو و طراحی خدمت.",2,100,"career-trade-customer-needs"],
    ["operations-and-quality","عملیات و کیفیت","فرایند، موجودی، کیفیت و رضایت مشتری.",4,450,"career-trade-operations"],
    ["business-planning","طرح کسب‌وکار","مدل درآمد، ریسک، مجوزها و برنامهٔ عملیاتی.",6,1000,"career-trade-business-plan"],
  ]}
];

export function previousCareerSkillActivity(activitySlug) {
  for (const path of paths) {
    const index=path.skills.findIndex(skill=>skill[5]===activitySlug);
    if(index>0)return path.skills[index-1][5];
  }
  return null;
}

export function listCareerPathways({interests=[],level=1,totalXp=0,completedActivitySlugs=[]}={}) {
  const selected=new Set(Array.isArray(interests)?interests:[]);
  const completed=new Set(Array.isArray(completedActivitySlugs)?completedActivitySlugs:[]);
  const safeLevel=Number.isInteger(level)&&level>0?level:1;
  const safeXp=Number.isInteger(totalXp)&&totalXp>=0?totalXp:0;
  return {
    version:CAREER_PATHWAY_VERSION,
    maxSelected:3,
    paths:paths.map(path=>({
      id:path.id,title:path.title,icon:path.icon,summary:path.summary,selected:selected.has(path.id),
      skills:path.skills.map(([id,title,description,minLevel,minXp,activitySlug],index)=>{
        const isCompleted=completed.has(activitySlug);
        const previousCompleted=index===0||completed.has(path.skills[index-1][5]);
        const available=safeLevel>=minLevel&&safeXp>=minXp&&previousCompleted;
        return {id,title,description,order:index+1,minLevel,minXp,activitySlug,
          status:isCompleted?"completed":available?"available":"locked",completed:isCompleted};
      })
    }))
  };
}

/**
 * Return a non-accredited pathway progress record for an approved career mission.
 * This is a learning milestone, not proof of professional competence.
 */
export function careerSkillCredentialForActivity(activitySlug) {
  for (const path of paths) {
    const index = path.skills.findIndex(skill => skill[5] === activitySlug);
    if (index >= 0) {
      return {
        skillKey: path.skills[index][0],
        careerPath: path.id,
        pathwayStage: index + 1,
        pathwayVersion: CAREER_PATHWAY_VERSION
      };
    }
  }
  return null;
}
