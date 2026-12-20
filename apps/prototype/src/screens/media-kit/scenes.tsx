import type { ReactNode } from 'react';

/*
 * Drawn pictures for the prototype, so that it needs no network and shows no real person or place. In the product these
 * are the photographs that a creator uploads.
 */
const SCENES: Record<string, ReactNode> = {
    window: (
        <>
            <path fill="#d9c7ae" d="M0 0h800v600H0z" />
            <path fill="#f4ead6" d="M90 0h330v390H90z" />
            <path fill="#cfdcd8" d="M112 0h134v180H112zM264 0h134v180H264zM112 198h134v172H112zM264 198h134v172H264z" />
            <path fill="#9db5a9" d="M112 330c40-34 92-30 134-8v48H112zM264 316c44-28 92-20 134 6v48H264z" />
            <path fill="#fff6df" opacity=".45" d="M420 0 800 250v190L420 190zM420 220l380 250v60L420 330z" />
            <path fill="#8f6748" d="M0 430h800v170H0z" />
            <path fill="#a77b57" d="M0 430h800v26H0z" />
            <path fill="#70503a" opacity=".5" d="M300 474h350l90 30H390z" />
            <path fill="#3f5f63" d="M300 372h196c0 66-40 104-98 104s-98-38-98-104z" />
            <path fill="#577e80" d="M300 372h196l-4 22H304z" />
            <path fill="#2f4a4e" d="M366 474h64v12h-64z" />
            <path
                fill="#efe3cf"
                d="M560 250h72l10 40c30 34 38 70 34 112-4 46-30 78-80 78s-76-32-80-78c-4-42 4-78 34-112z"
            />
            <path
                fill="#d9c6a8"
                d="M632 250h-22l12 44c26 34 32 66 28 108-4 44-22 70-54 78 50 0 76-32 80-78 4-42-4-78-34-112z"
            />
            <path fill="none" stroke="#efe3cf" strokeWidth="16" d="M518 306c-46 2-54 92 2 104" />
        </>
    ),
    hills: (
        <>
            <path fill="#34244c" d="M0 0h800v600H0z" />
            <path fill="#6a3b63" d="M0 120h800v480H0z" />
            <path fill="#b85f62" d="M0 210h800v390H0z" />
            <path fill="#e99b6c" d="M0 280h800v320H0z" />
            <circle cx="566" cy="300" r="46" fill="#ffd89a" />
            <path fill="#8d4a63" d="m0 350 130-70 110 60 140-96 150 110 120-58 150 64v240H0z" />
            <path fill="#5b3358" d="m0 430 170-74 150 70 170-60 160 64 150-40v210H0z" />
            <path fill="#2c1b3c" d="M0 500c160-56 280-30 420-10s250 4 380-34v144H0z" />
            <path fill="#f6c777" d="m204 500 62-96 66 100z" />
            <path fill="#d9894d" d="m266 404 66 100 34-10z" />
            <path fill="#6e3424" d="m252 502 16-56 18 58z" />
            <g fill="#f3dfe6">
                <circle cx="120" cy="70" r="3" />
                <circle cx="300" cy="40" r="2.5" />
                <circle cx="470" cy="96" r="3" />
                <circle cx="690" cy="56" r="3" />
                <circle cx="742" cy="150" r="2" />
            </g>
        </>
    ),
    desk: (
        <>
            <path fill="#75523b" d="M0 0h800v600H0z" />
            <path stroke="#694833" strokeWidth="5" d="M0 110h800M0 246h800M0 398h800M0 520h800" />
            <circle cx="640" cy="130" r="330" fill="#f3c982" opacity=".2" />
            <circle cx="640" cy="130" r="210" fill="#f9dca2" opacity=".26" />
            <path fill="#4d3424" opacity=".45" d="m226 150 296 44-52 366-296-44z" />
            <path fill="#f7efdf" d="m212 132 296 44-52 366-296-44z" />
            <path
                stroke="#5c4a52"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                d="m248 198 92 14m-100 30 206 30m-212 12 196 28m-202 12 204 30m-210 12 150 22"
            />
            <path
                stroke="#8e1650"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
                d="M356 486c16-30 28 18 40-8s20 22 38 4"
            />
            <path fill="#1f1a2b" d="m560 300 18 10-96 190-26 22 6-34z" />
            <path fill="#d8a94f" d="m482 500-26 22 6-34z" />
            <circle cx="640" cy="130" r="92" fill="#2f5a55" />
            <circle cx="640" cy="130" r="66" fill="#3f736c" />
            <circle cx="640" cy="130" r="18" fill="#f9dca2" />
        </>
    ),
    garden: (
        <>
            <path fill="#b9cfc8" d="M0 0h800v600H0z" />
            <path fill="#7fa287" d="M0 190c110-70 220-30 320-60s240-40 480 40v430H0z" />
            <path fill="#4f7a5e" d="M250 250c50-60 110-50 150-20s110 20 150 60v240H250z" />
            <path fill="#e7d3a5" d="m380 360 50 0 110 240H270z" />
            <g fill="#d9667b">
                <circle cx="300" cy="366" r="13" />
                <circle cx="326" cy="398" r="17" />
                <circle cx="286" cy="430" r="19" />
                <circle cx="500" cy="376" r="13" />
                <circle cx="486" cy="412" r="16" />
            </g>
            <g fill="#f5e6c5">
                <circle cx="520" cy="436" r="17" />
                <circle cx="306" cy="476" r="16" />
            </g>
            <path
                fill="#a5573f"
                fillRule="evenodd"
                d="M0 70h800v530H0zM230 600h340V300c0-96-72-172-170-172s-170 76-170 172z"
            />
            <path
                stroke="#8b4632"
                strokeWidth="5"
                fill="none"
                d="M0 130h270M530 130h270M0 190h226M576 190h224M0 250h210M590 250h210M0 310h210M590 310h210M0 370h210M590 370h210M0 430h210M590 430h210M0 490h210M590 490h210M0 550h210M590 550h210"
            />
            <path
                fill="none"
                stroke="#c98064"
                strokeWidth="24"
                d="M218 600V300c0-104 78-184 182-184s182 80 182 184v300"
            />
            <path fill="#3d6650" d="M0 70h190c10 60-40 60-36 110s-50 40-54 96-60 30-62 80-38 30-38 50z" />
        </>
    ),
    cup: (
        <>
            <path fill="#314a52" d="M0 0h800v600H0z" />
            <path fill="#3c5962" d="M0 0h400v300H0zM400 300h400v300H400z" />
            <circle cx="410" cy="310" r="262" fill="#20343b" opacity=".5" />
            <circle cx="400" cy="292" r="262" fill="#e6d3b3" />
            <circle cx="400" cy="292" r="244" fill="#efdfc4" />
            <path fill="#c9b490" opacity=".7" d="M318 268h232l70 76-150 74H350z" />
            <circle cx="360" cy="280" r="126" fill="#b4475c" />
            <circle cx="360" cy="280" r="108" fill="#c65a6e" />
            <path fill="none" stroke="#f7f0e4" strokeWidth="18" d="M434 240c40-34 74 10 38 40" />
            <circle cx="360" cy="280" r="80" fill="#f7f0e4" />
            <circle cx="360" cy="280" r="66" fill="#5a3524" />
            <path fill="#d9ac7c" d="M360 326c-30-22-42-38-42-56 0-24 32-28 42-6 10-22 42-18 42 6 0 18-12 34-42 56z" />
            <path fill="#f7f0e4" d="m520 366 24-10 60 112-24 12z" />
            <ellipse cx="528" cy="352" rx="24" ry="32" fill="#f7f0e4" transform="rotate(-28 528 352)" />
        </>
    ),
};

/** A picture of the kit: one of the drawings, or a file from this device. */
export function Picture({ source, alt, className }: { source: string; alt: string; className?: string }) {
    if (!(source in SCENES)) return <img src={source} alt={alt} className={className} />;
    return (
        <svg
            viewBox="0 0 800 600"
            preserveAspectRatio="xMidYMid slice"
            {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
            className={className}
        >
            {SCENES[source]}
        </svg>
    );
}
