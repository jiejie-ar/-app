package com.studyatelier.companion;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppMonitorPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
