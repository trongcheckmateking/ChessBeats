import { ToggleButton, ToggleButtonGroup } from '@mui/material'
import { setLanguage, useLanguage } from '../i18n/locale.js'
export default function LanguageSwitch(){
 const language=useLanguage()
 return <ToggleButtonGroup size="small" exclusive value={language} onChange={(_,value)=>value && setLanguage(value)} aria-label="Language" sx={{bgcolor:'transparent',boxShadow:'none'}}><ToggleButton value="vi" aria-label="Tiếng Việt">VI</ToggleButton><ToggleButton value="en" aria-label="English">EN</ToggleButton></ToggleButtonGroup>
}
