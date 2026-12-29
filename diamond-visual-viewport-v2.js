(() => {
  "use strict";
  // Shared DIAMOND mobile visual viewport contract. Geometry only: no native
  // keyboard/accessory bar manipulation, no scrollTo, no zoom restriction.
  if (window.DiamondVisualViewport?.version === "1.1.0") return;
  const instances = new WeakMap();
  const defaultQuery = "(max-width: 720px), (max-width: 1024px) and (pointer: coarse)";
  const vars = ["--diamond-vv-top","--diamond-vv-height","--diamond-vv-bottom","--diamond-vv-safe-bottom"];
  const attrs = ["data-diamond-viewport-active","data-diamond-viewport-keyboard-open"];
  function mount({root,editor,mobileQuery=defaultQuery}={}) {
    if (!(root instanceof Element)) throw new TypeError("A DIAMOND viewport root is required.");
    if (instances.has(root)) return instances.get(root);
    if (typeof editor !== "string" && typeof editor !== "function") throw new TypeError("A composer editor selector or predicate is required.");
    const query = window.matchMedia(mobileQuery);
    const vv = window.visualViewport;
    const previous = vars.map(name => [name,root.style.getPropertyValue(name),root.style.getPropertyPriority(name)]);
    const previousAttrs = attrs.map(name => [name,root.getAttribute(name)]);
    const subscriptions=[];
    const listen=(target,event,fn,options)=>{ if (!target?.addEventListener) return;target.addEventListener(event,fn,options);subscriptions.push(()=>target.removeEventListener(event,fn,options)); };
    let frame=0, disposed=false, baseline=null, keyboard=false, rotatedWhileOpen=false, orientationReset=false, restingViewport=null, restorationHeight=null;
    const px=value=>Math.round(value*100)/100+"px";
    const isEditor=()=>{
      const element=document.activeElement;
      if (!element||!root.contains(element)) return false;
      return typeof editor==="function" ? Boolean(editor(element)) : element.matches(editor);
    };
    function deactivate(){
      root.dataset.diamondViewportActive="false";
      root.dataset.diamondViewportKeyboardOpen="false";
      for(const name of vars)root.style.removeProperty(name);
    }
    function measure(){
      frame=0;if(disposed)return;
      const viewport=window.visualViewport;
      const scale=viewport?.scale??1;
      const width=viewport?.width??window.innerWidth;
      const height=viewport?.height??window.innerHeight;
      const offsetTop=Math.max(0,viewport?.offsetTop??0);
      const layoutHeight=document.documentElement.clientHeight||window.innerHeight;
      // Pinch zoom must remain under the browser's own control.
      if(!query.matches||![scale,width,height,offsetTop,layoutHeight].every(Number.isFinite)||width<=1||height<=1||layoutHeight<=1||Math.abs(scale-1)>0.02){deactivate();return}
      const focused=isEditor();
      const widthChanged=baseline&&Math.abs(width-baseline.width)>Math.max(4,baseline.width*0.08);
      const layoutWidth=document.documentElement.clientWidth||window.innerWidth;
      // A resize can arrive before visualViewport catches up. Do not treat
      // stale, differently-sized width/height snapshots as new baselines.
      if(Math.abs(width-layoutWidth)>Math.max(4,layoutWidth*0.08)){return}
      if(keyboard&&restingViewport&&Math.abs(width-restingViewport.width)>Math.max(4,restingViewport.width*0.08)&&
         (restingViewport.width>restingViewport.layoutHeight)!==(width>layoutHeight)){
        restorationHeight=restingViewport.width;
      }
      if(!baseline||widthChanged||orientationReset){
        rotatedWhileOpen=Boolean(keyboard&&focused&&(widthChanged||orientationReset));
        baseline={width,height,layoutHeight,gap:Math.max(0,layoutHeight-height)};
        orientationReset=false;
      }
      // Compare like-sized scale-one viewports; do not assume keyboard pixels.
      // Layout-resize engines shrink both heights. Pan-only engines shrink
      // visualViewport height and may increase offsetTop; visible bottom is
      // always offsetTop + height, not height alone.
      const threshold=Math.max(2,baseline.height*0.06);
      const contraction=Math.max(0,baseline.height-height,baseline.layoutHeight-layoutHeight,Math.max(0,layoutHeight-height)-baseline.gap);
      const expanded=height>baseline.height+threshold;
      if(expanded)rotatedWhileOpen=false;
      let measured=contraction>threshold || (rotatedWhileOpen&&focused);
      // If first attached while a focused keyboard is already reducing the
      // visual viewport relative to the layout viewport, use that evidence.
      if(focused&&baseline.height===height&&layoutHeight-height>layoutHeight*0.14) measured=true;
      // An orientation swap can otherwise latch the keyboard flag even when
      // the new viewport is fully restored but the editor remains focused.
      // Require actual zero-gap/unpanned geometry and the previous resting
      // width as a credible new full-height estimate, not keyboard pixels.
      const restoredRotation=restorationHeight!==null&&offsetTop<=2&&Math.abs(layoutHeight-height)<=2&&
        height>=restorationHeight-Math.max(2,restorationHeight*0.06);
      if(restoredRotation){measured=false;rotatedWhileOpen=false;restorationHeight=null;}
      
      keyboard=Boolean((focused||keyboard)&&measured);
      if(!keyboard){
        rotatedWhileOpen=false;
        // Browser toolbar changes and rotations establish a fresh *unfocused*
        // baseline, never overwrite an observed keyboard contraction.
        if(!focused||expanded||restoredRotation)baseline={width,height,layoutHeight,gap:Math.max(0,layoutHeight-height)};
        if(!focused||expanded||restoredRotation||!restingViewport)restingViewport={width,layoutHeight};
      }
      const bottom=offsetTop+height;
      root.style.setProperty("--diamond-vv-top",px(offsetTop));
      root.style.setProperty("--diamond-vv-height",px(height));
      root.style.setProperty("--diamond-vv-bottom",px(bottom));
      root.style.setProperty("--diamond-vv-safe-bottom",keyboard?"0px":"env(safe-area-inset-bottom, 0px)");
      root.dataset.diamondViewportActive="true";
      root.dataset.diamondViewportKeyboardOpen=String(keyboard);
    }
    const schedule=()=>{if(!disposed&&!frame)frame=requestAnimationFrame(measure);};
    const orientation=()=>{orientationReset=true;schedule();};
    const refresh=()=>{if(disposed)return;if(frame){cancelAnimationFrame(frame);frame=0;}measure();};
    listen(window,"resize",schedule,{passive:true});
    listen(window,"scroll",schedule,{passive:true});
    listen(window,"orientationchange",orientation,{passive:true});
    listen(window,"pageshow",schedule,{passive:true});
    listen(vv,"resize",schedule,{passive:true});
    listen(vv,"scroll",schedule,{passive:true});
    listen(document,"focusin",schedule,{passive:true});
    listen(document,"focusout",schedule,{passive:true});
    listen(document,"visibilitychange",schedule,{passive:true});
    listen(query,"change",schedule);
    listen(window.screen?.orientation,"change",orientation);
    const controller=Object.freeze({refresh,destroy(){
      if(disposed)return;disposed=true;if(frame)cancelAnimationFrame(frame);
      for(const unsubscribe of subscriptions)unsubscribe();
      for(const [name,value,priority] of previous){if(value)root.style.setProperty(name,value,priority);else root.style.removeProperty(name);}
      for(const [name,value] of previousAttrs){if(value===null)root.removeAttribute(name);else root.setAttribute(name,value);}
      instances.delete(root);
    }});
    instances.set(root,controller);measure();return controller;
  }
  window.DiamondVisualViewport=Object.freeze({version:"1.1.0",mount});
})();
