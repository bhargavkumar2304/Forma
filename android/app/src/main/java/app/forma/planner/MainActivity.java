package app.forma.planner;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 15 and later always draw behind the system bars. Do the same on older versions,
        // or the system insets the page and its own safe-area padding is then added a second time.
        // After super: it switches from the launch theme, which would otherwise leave a title bar behind.
        // The app then sets light or dark icons itself, to match its own theme (src/native.ts).
        SystemBarStyle bars = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT);
        EdgeToEdge.enable(this, bars, bars);
    }
}
