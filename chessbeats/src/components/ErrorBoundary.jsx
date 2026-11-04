import { t as translate } from "../i18n/locale.js";
import { Component } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false
    };
  }
  static getDerivedStateFromError() {
    return {
      hasError: true
    };
  }
  componentDidCatch(error, info) {
    console.error('ChessBeats render error:', error, info);
  }
  render() {
    if (!this.state.hasError) return this.props.children;
    return <Box sx={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      p: 3
    }}>
        <Stack spacing={2} sx={{
        width: 'min(100%, 560px)'
      }}>
          <Typography variant="h4">{translate("ChessBeats g\u1EB7p l\u1ED7i hi\u1EC3n th\u1ECB")}</Typography>
          <Alert severity="error">{translate("C\xF3 l\u1ED7i ngo\xE0i d\u1EF1 ki\u1EBFn khi render giao di\u1EC7n. D\u1EEF li\u1EC7u History trong LocalStorage v\u1EABn \u0111\u01B0\u1EE3c gi\u1EEF nguy\xEAn.")}</Alert>
          <Button variant="contained" onClick={() => window.location.reload()}>{translate("T\u1EA3i l\u1EA1i \u1EE9ng d\u1EE5ng")}</Button>
        </Stack>
      </Box>;
  }
}
