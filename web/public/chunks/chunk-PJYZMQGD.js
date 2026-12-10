var t=(e,n)=>({label:"Sign in",onPress:()=>{n?.(),e("welcome")}});function i(e,n,s){return e?.status===401?[e.message,t(n)]:[s??e?.message,void 0]}export{t as a,i as b};
