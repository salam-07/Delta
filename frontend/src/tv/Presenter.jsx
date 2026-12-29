import { memo, useId } from "react";

const skin = {
    porcelain: ["#fff1df","#f2bea3","#ce8772","#804539"],
    honey: ["#ffe1bd","#e3a57c","#b7694f","#68362e"],
    bronze: ["#f4ba86","#ca8355","#934c32","#54271e"],
    umber: ["#d79371","#995737","#713a29","#361914"],
};
const hair = {
    espresso: ["#533b37","#281b1c","#100d14"], chestnut: ["#a36545","#5a3026","#241216"],
    silver: ["#fcf4e8","#9c9997","#464350"], gold: ["#ffe9a5","#c28c52","#653e2c"],
};
const suits = {
    navy: ["#43587b","#1a2a48","#091124"], charcoal: ["#5a5961","#31313c","#19191f"],
    wine: ["#cd3648","#941532","#490923"], teal: ["#278088","#0d505c","#072932"],
    ivory: ["#fffcf4","#ded7cd","#958983"],
};

// Original layered vector portraits. All dimensions use the same face-local
// coordinate system, including the animated lids, jaw and lip contours.
function Presenter({ person, speaking = false }) {
    const prefix = useId();
    const fill = key => "url(#" + prefix + key + ")";
    const [light, mid, shade, dark] = skin[person.tone];
    const [glint, strand, root] = hair[person.hair];
    const [edge, cloth, deep] = suits[person.jacket];
    const long = ["bob","waves"].includes(person.style);
    const wave = person.style === "waves";
    const lip = long ? "#943140" : dark;
    const stops = colors => colors.map((color, i) =>
        <stop key={i} offset={i / (colors.length - 1)} stopColor={color}/>);
    return <svg className={"tv-person" + (speaking ? " talking" : "")} viewBox="0 0 400 430" aria-hidden="true">
        <defs>
            <radialGradient id={prefix+"face"} cx=".4" cy=".38" r=".63">{stops([light,mid,mid,shade,dark])}</radialGradient>
            <linearGradient id={prefix+"neck"} x2=".32" y2="1">{stops([dark,dark,shade,mid])}</linearGradient>
            <linearGradient id={prefix+"hair"} x2=".88" y2=".5">{stops([root,strand,glint,strand,root])}</linearGradient>
            <linearGradient id={prefix+"coat"} x2=".15" y2="1">{stops([edge,cloth,cloth,deep])}</linearGradient>
            <linearGradient id={prefix+"lapel"} x2=".8" y2=".34">{stops([deep,cloth,edge,cloth])}</linearGradient>
            <radialGradient id={prefix+"blush"}><stop stopColor={long ? "#b33432" : shade} stopOpacity=".43"/><stop offset="1" stopColor={shade} stopOpacity="0"/></radialGradient>
            <linearGradient id={prefix+"nose"}><stop stopColor={shade} stopOpacity="0"/><stop offset=".55" stopColor={light}/><stop offset=".8" stopColor={shade}/><stop offset="1" stopColor={shade} stopOpacity="0"/></linearGradient>
            <linearGradient id={prefix+"shirt"} x2=".8" y2=".5">{stops(["#a8b1c4","#fff","#e9edf3","#afb3bf"])}</linearGradient>
        </defs>
        {long && <path fill={root} d="M108 105Q95 46 200 25Q294 19 291 124L311 280L93 287Z"/>}
        <path fill={fill("neck")} d="M158 169L156 222L115 250L199 368L288 246L244 222L242 170Z"/>
        <path fill={fill("shirt")} d="M142 220L200 284L256 221L288 273L211 419H170L119 267Z"/>
        {!long && <>
            <path fill="#8f1627" d="M182 267H218L207 289L222 400H178L193 289Z"/>
            <path fill="white" d="M156 206L200 264L171 295L131 233ZM244 206L200 264L229 295L269 233Z"/>
        </>}
        {[-1,1].map(side => <g key={side} transform={side < 0 ? "translate(400 0) scale(-1 1)" : undefined}>
            <path fill={fill("coat")} d="M145 219L54 250Q24 258 17 304L-4 433H208L200 389Z"/>
            <path fill={deep} opacity=".45" d="M35 264Q65 307 69 429H43Q57 315 35 264"/>
            <path fill={deep} d="M151 218L89 272L114 275L87 301L201 418Z"/>
            <path fill={fill("lapel")} stroke={edge} strokeWidth=".7" d="M152 212L92 263L118 273L94 292L200 401Q169 310 152 212Z"/>
        </g>)}
        <g transform="translate(266 289) rotate(21)"><rect x="-2" y="0" width="6" height="27" fill="#161623"/><rect x="-7" y="-2" rx="5" width="15" height="18" fill="#282633"/><path stroke="#85808b" d="M-5 3L4 2"/></g>
        <g className="tv-head">
            {[1,-1].map(side => <g key={side} transform={side < 0 ? "translate(400 0) scale(-1 1)" : undefined}>
                <path fill={shade} d="M131 110Q103 85 119 133Q136 176 141 140Z"/>
                <path fill={dark} d="M126 119Q114 106 120 123L132 139Z"/>
                {long && <circle cx="132" cy="151" r="5" fill="#ffedc9" stroke="#b5844f"/>}
            </g>)}
            <path fill={fill("face")} d={long
                ? "M124 93C117 13 288 -5 276 96L269 146Q266 175 219 206Q200 217 181 206Q139 178 132 151Z"
                : "M124 102Q111 19 196 20Q285 17 276 99L269 161Q267 183 228 208Q199 218 171 208Q137 183 132 161Z"}/>
            <path fill={shade} opacity=".19" d="M257 63Q269 109 247 150L235 186L207 209Q275 189 275 107Z"/>
            {[1,-1].map(side => <g key={side} transform={side < 0 ? "translate(400 0) scale(-1 1)" : undefined}>
                <ellipse cx="157" cy="141" rx="34" ry="23" fill={fill("blush")}/>
                <g transform={wave ? "translate(164 111) scale(.88 .84) translate(-164 -111)" :
                    long ? "translate(160 109) rotate(-4) scale(.92 .76) translate(-164 -111)" :
                        "translate(166 112) scale(.86 .69) translate(-164 -111)"}>
                <path fill={light} opacity=".14" d="M140 127Q154 136 175 127Q151 143 140 127"/>
                <path fill={dark} opacity=".18" d="M137 106Q169 77 187 103L192 138L179 118L142 110Z"/>
                <path fill={root} opacity=".9" d={long ? "M137 94Q150 79 182 92L187 99Q153 87 137 94" : "M136 93Q147 79 185 91L187 99L149 91Z"}/>
                <path fill="none" stroke={shade} strokeWidth="1.7" d="M144 105Q162 94 181 107M149 118Q164 125 179 118"/>
                <g className="tv-eye">
                    <path fill="#fff7e9" d="M145 111Q162 98 181 113Q164 124 145 111"/>
                    <circle fill="#372121" cx="164" cy="111.5" r="7.3"/>
                    <circle fill="#754933" cx="164" cy="111" r="6"/>
                    <circle fill="#130f15" cx="164" cy="111" r="4.6"/>
                    <circle fill="white" cx={side > 0 ? 161 : 167} cy="109" r="1.85"/>
                    <path fill="#251216" d="M139 105Q144 110 150 106Q166 99 183 113Q162 101 146 113Z"/>
                    <path fill="none" stroke={dark} strokeWidth=".9" d="M144 110Q156 124 181 114"/>
                </g>
                </g>
                <path fill={dark} opacity=".65" d="M188 139Q177 146 190 148Q199 148 193 145L185 145Z"/>
                {person.glasses && <path fill="#94bbda" fillOpacity=".09" stroke="#191823" strokeWidth="3.5" d="M130 103L141 105Q164 100 190 106L200 106L190 106Q191 132 168 131Q139 134 141 105Z"/>}
            </g>)}
            <path fill={fill("nose")} opacity=".47" d="M194 103L180 144Q196 150 218 142L205 100Z"/>
            <path fill={dark} opacity=".62" d="M184 145Q188 141 195 146Q200 149 205 146Q212 141 216 145Q208 146 204 150L196 150Z"/>
            <path fill={light} opacity=".25" d="M195 114L201 112L201 140L189 142Z"/>
            <path fill={dark} opacity=".24" d="M182 183Q200 187 216 183Q196 196 182 183"/>
            {!long && <path fill={root} opacity=".18" d="M131 137Q148 177 164 171Q171 159 189 155H211Q229 159 236 171Q252 174 269 137L264 171Q231 216 200 212Q169 216 136 171Z"/>}
            <g transform={wave ? "translate(200 165) scale(.91 .87) translate(-200 -165)" :
                long ? "translate(200 166) scale(.85 1.04) translate(-200 -165)" : "translate(200 170) scale(.88 .8) translate(-200 -165)"}>
            <path fill={lip} opacity={long ? 1 : .7} d="M169 164Q178 166 193 160L200 162L207 160Q222 166 231 164L201 171Z"/>
            <g className="tv-lip"><path fill={long ? "#c04a54" : "#ac5a49"} d="M170 165Q201 171 230 165Q200 192 170 165"/>
                <path fill={light} opacity=".5" d="M190 173L207 172Q200 176 190 173"/></g>
            <g className="tv-mouth">
                <path fill="#411321" d="M169 164Q200 169 231 164Q201 185 169 164"/>
                <path fill="#fff2e1" d="M179 166Q200 168 221 166Q202 175 179 166"/>
            </g>
            </g>
            {long ? <>
                <path fill={fill("hair")} d={wave
                    ? "M234 46C201 88 117 62 135 153Q163 249 96 310Q110 262 84 233C56 180 110 153 103 99Q106 -5 202 9Q234 5 249 28Q303 45 287 140C282 177 337 199 293 273Q305 237 263 206Q239 184 266 117Q273 76 234 46"
                    : "M239 54Q166 100 131 83Q119 180 158 205L101 214Q88 199 101 108Q95 3 197 8Q290 7 292 116L299 207L245 203Q281 148 264 88Z"}/>
                <g fill="none" stroke={glint} opacity=".53" strokeWidth="2">
                    {Array.from({length:7},(_,i)=><path key={i} d={"M"+(231-i*2)+" "+(26+i*2)+"Q"+(90+i*6)+" "+(4+i*12)+" 119 139Q"+(120+i*4)+" 168 "+(97+i*4)+" 205"}/>)}
                    <path d="M244 33Q296 69 275 132T291 231M187 17Q88 43 112 163"/>
                </g>
            </> : <>
                <path fill={fill("hair")} d={person.style === "part"
                    ? "M128 119L111 67Q106 41 130 35C160 -3 244 9 250 28Q299 30 271 122L262 79L245 54Q206 76 142 60L133 83Z"
                    : "M127 122Q86 18 182 15Q299 -1 271 123L260 75L240 57L200 62L153 56L135 76Z"}/>
                <path fill="none" stroke={glint} strokeWidth="3" opacity=".7" d="M136 48Q168 10 239 36Q205 20 150 53M145 57Q174 32 237 42M252 39L273 75"/>
            </>}
        </g>
    </svg>;
}
export default memo(Presenter);
