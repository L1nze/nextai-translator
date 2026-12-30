/** """以折纸飞机和虚线航迹标记等待译文的区域。""" */
import { useTranslation } from 'react-i18next'

/** Inline vector artwork requires no network request. */
export function EmptyResult() {
    const { t } = useTranslation()
    return (
        <div className='nt-empty'>
            <svg width='200' height='102' viewBox='0 0 200 102' aria-hidden='true'>
                <defs>
                    <linearGradient id='wing' x1='0' y1='0' x2='1' y2='.6'>
                        <stop stopColor='#b5caff' />
                        <stop offset='1' stopColor='#7163ef' />
                    </linearGradient>
                    <linearGradient id='fold' x1='.2' y1='1' x2='.6' y2='0'>
                        <stop stopColor='#8e92ff' />
                        <stop offset='1' stopColor='#5c53e8' />
                    </linearGradient>
                </defs>
                <ellipse cx='107' cy='88' rx='32' ry='3.8' fill='currentColor' opacity='.09' />
                <path
                    d='M13 70C42 89 75 69 63 59S48 82 79 74Q89 72 96 64'
                    fill='none'
                    stroke='currentColor'
                    strokeDasharray='3.5 4.5'
                    strokeLinecap='round'
                    strokeWidth='1.6'
                    opacity='.6'
                />
                <path d='M66 37 142 13l-39 43-15-8z' fill='url(#wing)' />
                <path d='M88 48 142 13 96 71z' fill='#5149cc' />
                <path d='m96 71 3-18 43-40-26 48z' fill='#aeb4ff' />
                <path d='M99 53 142 13l-15 63z' fill='url(#fold)' />
                <path d='M70 37 142 13 88 48' fill='none' stroke='#e2e8ff' strokeWidth='1.6' opacity='.62' />
                <path
                    d='M55 18q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7M158 49q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9'
                    fill='currentColor'
                    opacity='.55'
                />
                <circle cx='41' cy='43' r='2.6' fill='#90c3ff' />
                <circle cx='174' cy='36' r='2.1' fill='#ffb774' />
            </svg>
            <span>{t('Your result will appear here')}</span>
        </div>
    )
}
