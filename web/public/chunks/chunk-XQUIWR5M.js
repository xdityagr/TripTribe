function c(t=""){let o=[...t].reduce((e,r)=>(e*33+r.charCodeAt(0))%997,5);return`${o*37%100}% ${30+o*11%50}%`}export{c as a};
