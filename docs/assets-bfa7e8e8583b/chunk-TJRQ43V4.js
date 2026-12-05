function e(t){let n=String(t??"");return/^\s*[=+@-]|^[\t\r\n]/.test(n)&&(n="'"+n),'"'+n.replaceAll('"','""')+'"'}function r(t){return"\uFEFF"+t.map(n=>n.map(e).join(";")).join(`\r
`)+`\r
`}export{r as a};
