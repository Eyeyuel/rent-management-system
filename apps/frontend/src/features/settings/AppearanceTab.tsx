import { Box, Button, Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { type ThemePreference, useAppStore } from '../../stores/app-store.ts';
import { THEME_PRESET_LIST } from '../../theme/tokens.ts';

export function AppearanceTab() {
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const themePreset = useAppStore((s) => s.themePreset);
  const setThemePreset = useAppStore((s) => s.setThemePreset);

  return (
    <Stack spacing={2.5}>
      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Box>
              <Typography variant="h3" component="h2">
                Color Mode
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Choose light, dark, or match your Windows/Linux desktop preference.
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
              {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => (
                <Button
                  key={pref}
                  variant={themePreference === pref ? 'contained' : 'outlined'}
                  onClick={() => setThemePreference(pref)}
                >
                  {pref === 'system'
                    ? 'System Default'
                    : pref === 'light'
                      ? 'Light Mode'
                      : 'Dark Mode'}
                </Button>
              ))}
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Box>
              <Typography variant="h3" component="h2">
                Brand Theme Preset
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Driven by centralized MUI CSS theme variables and tokens across every page.
              </Typography>
            </Box>
            <Grid container spacing={2}>
              {THEME_PRESET_LIST.map((preset) => {
                const selected = themePreset === preset.id;
                return (
                  <Grid key={preset.id} size={{ xs: 12, sm: 6 }}>
                    <Card
                      onClick={() => setThemePreset(preset.id)}
                      sx={{
                        cursor: 'pointer',
                        borderColor: selected ? 'primary.main' : 'divider',
                        borderWidth: selected ? 2 : 1,
                      }}
                    >
                      <CardContent>
                        <Stack
                          direction="row"
                          spacing={1.5}
                          sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                        >
                          <Box>
                            <Typography variant="subtitle1">{preset.label}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {preset.description}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={0.75}>
                            <Box
                              sx={{
                                width: 20,
                                height: 20,
                                borderRadius: '50%',
                                bgcolor:
                                  preset.buttonStyle === 'monochrome'
                                    ? (preset.light.containedBg ?? preset.light.primary)
                                    : preset.light.primary,
                                border: 1,
                                borderColor: 'divider',
                              }}
                            />
                            <Box
                              sx={{
                                width: 20,
                                height: 20,
                                borderRadius: '50%',
                                bgcolor:
                                  preset.buttonStyle === 'monochrome'
                                    ? preset.light.primary
                                    : preset.light.secondary,
                                border: 1,
                                borderColor: 'divider',
                              }}
                            />
                          </Stack>
                        </Stack>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
