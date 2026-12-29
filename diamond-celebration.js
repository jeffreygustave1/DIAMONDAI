/* DIAMOND Celebration calendar v2. Civil date on this device only.
 * Public UI follows the automatic schedule. No account preference, authority
 * inference, permissions, geolocation, telemetry or network requests. */
(()=>{"use strict";
 if(window.__diamondCelebrationV2)return;
 window.__diamondCelebrationV2=true;
 const root=document.documentElement;
 const calendar=Object.freeze({"05-18":"haitian-flag-day","12-25":"christmas"});
 let timer=null,lastHoliday;
 function getHoliday(now){const month=String(now.getMonth()+1).padStart(2,"0"),day=String(now.getDate()).padStart(2,"0");return calendar[month+"-"+day]||"";}
 // Read-only compatibility: holiday selection is not a browser preference.
 window.DiamondCelebration=Object.freeze({holiday:getHoliday,isEnabled:()=>true});
 function refresh(){const holiday=getHoliday(new Date());
  if(holiday)root.dataset.diamondCelebration=holiday;else delete root.dataset.diamondCelebration;
  if(lastHoliday!==holiday){lastHoliday=holiday;document.dispatchEvent(new Event("diamondcelebrationchange"));}
 }
 function schedule(){if(timer!==null){clearTimeout(timer);timer=null;}refresh();if(document.hidden)return;
  const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,0,0);
  timer=setTimeout(schedule,Math.max(1,Math.min(60000,next.getTime()-now.getTime()+25)));
 }
 document.addEventListener("visibilitychange",schedule);
 window.addEventListener("focus",schedule);window.addEventListener("pageshow",schedule);
 window.addEventListener("pagehide",()=>{if(timer!==null){clearTimeout(timer);timer=null;}});
 schedule();
})();
